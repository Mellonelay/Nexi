import {
  BadRequestException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from "@nestjs/common";
import { createHmac, timingSafeEqual } from "crypto";
import { ConfigService } from "@nestjs/config";
import { Optional } from "@nestjs/common";
import { FinancialOperationsService } from "../financial/financial-operations.service";
import { MiningService } from "../mining/mining.service";
import { LoanService } from "../loans/loans.service";
import { SqliteFinancialCommandGateway } from "../sqlite/sqlite-financial-command.gateway";

export type WorkflowCommand = {
  workflow: string;
  instanceId: string;
  action: string;
  entityId: string;
  idempotencyKey: string;
  payload: Record<string, unknown>;
};

@Injectable()
export class WorkflowCommandsService {
  constructor(
    private readonly financial: FinancialOperationsService,
    private readonly mining: MiningService,
    private readonly loans: LoanService,
    private readonly d1: SqliteFinancialCommandGateway,
    @Optional() private readonly config: ConfigService = new ConfigService(),
  ) {}

  assertSignature(
    input: WorkflowCommand,
    signature: string | undefined,
    timestampHeader: string | undefined,
  ): void {
    const secret = this.config.get<string>("JWT_SECRET");
    const timestamp = Number(timestampHeader);
    if (
      !secret ||
      !signature ||
      !Number.isFinite(timestamp) ||
      Math.abs(Date.now() - timestamp) > 5 * 60 * 1000
    ) {
      throw new UnauthorizedException("Workflow command authentication failed");
    }
    const expected = createHmac("sha256", secret)
      .update(
        JSON.stringify([
          timestamp,
          input.workflow,
          input.instanceId,
          input.action,
          input.entityId,
          input.idempotencyKey,
          input.payload ?? {},
        ]),
      )
      .digest("hex");
    const actual = Buffer.from(signature, "hex");
    const expectedBuffer = Buffer.from(expected, "hex");
    if (
      actual.length !== expectedBuffer.length ||
      !timingSafeEqual(actual, expectedBuffer)
    ) {
      throw new UnauthorizedException("Workflow command authentication failed");
    }
  }

  async execute(input: WorkflowCommand): Promise<Record<string, unknown>> {
    if (!this.d1.isEnabled())
      throw new UnauthorizedException("D1 workflow authority is unavailable");
    if (
      !/^(mining|loan)$/.test(input.workflow) ||
      !/^[A-Za-z0-9._:-]{1,160}$/.test(input.entityId) ||
      !input.idempotencyKey?.trim()
    ) {
      throw new BadRequestException("Invalid workflow command");
    }
    const payload = input.payload ?? {};
    if (input.workflow === "mining") return this.miningCommand(input, payload);
    return this.loanCommand(input, payload);
  }

  private async miningCommand(
    input: WorkflowCommand,
    payload: Record<string, unknown>,
  ): Promise<Record<string, unknown>> {
    const subscription: any = await this.d1.getMiningSubscription(
      input.entityId,
    );
    if (!subscription)
      throw new NotFoundException("Mining subscription not found");
    if (String(subscription.planAccrualPolicy) === "completed-term-days-v1") {
      const done = String(subscription.status) !== "ACTIVE";
      if (done) return { done: true, state: subscription.status };
      if (input.action === "plan" || input.action === "accrual-checkpoint") {
        const schedule = await this.d1.getMiningEarnedSchedule(input.entityId);
        if (!schedule) throw new BadRequestException("Mining earned schedule unavailable");
        return { done: false, state: subscription.status, nextRunAt: schedule.nextRunAt,
          accrualCheckpoint: { subscriptionId: input.entityId, throughAt: schedule.throughAt, policy: "completed-term-days-v1" } };
      }
      if (input.action === "accrue") {
        const checkpoint = payload.accrualCheckpoint as Record<string, unknown> | undefined;
        if (!checkpoint || checkpoint.subscriptionId !== input.entityId || checkpoint.policy !== "completed-term-days-v1" ||
            typeof checkpoint.throughAt !== "string" || !Number.isFinite(Date.parse(checkpoint.throughAt)) ||
            Date.parse(checkpoint.throughAt) > Date.now()) throw new BadRequestException("Invalid mining earned schedule checkpoint");
        const result = await this.mining.accrue(input.entityId, checkpoint.throughAt);
        const current = await this.d1.getMiningSubscription(input.entityId);
        if (!current) throw new NotFoundException("Mining subscription not found");
        const done = String(current.status) !== "ACTIVE";
        const schedule = done ? null : await this.d1.getMiningEarnedSchedule(input.entityId);
        return { done, state: current.status, nextRunAt: schedule?.nextRunAt ?? new Date().toISOString(), result };
      }
      throw new BadRequestException("Unsupported mining workflow action");
    }
    if (input.action === "plan") {
      const end = subscription.endDate
        ? new Date(String(subscription.endDate)).getTime()
        : 0;
      return {
        done: String(subscription.status) !== "ACTIVE",
        state: subscription.status,
        nextRunAt:
          end && end <= Date.now()
            ? new Date().toISOString()
            : new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
        subscription,
      };
    }
    if (input.action === "accrual-checkpoint") {
      return {
        done: String(subscription.status) !== "ACTIVE",
        state: subscription.status,
        accrualCheckpoint: await this.d1.getMiningAccrualCheckpoint(input.entityId),
      };
    }
    if (input.action === "accrue") {
      // Local workflows persist this native reward watermark BEFORE executing.
      // On crash replay, canonical accrual rows prove whether work already ran;
      // a new calendar day must not turn the same step into another credit.
      if (payload.accrualCheckpoint !== undefined) {
        const checkpoint = payload.accrualCheckpoint as Record<string, unknown>;
        if (!checkpoint || Array.isArray(checkpoint) || checkpoint.subscriptionId !== input.entityId
          || !Number.isSafeInteger(checkpoint.rewardCount) || Number(checkpoint.rewardCount) < 0
          || typeof checkpoint.day !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(checkpoint.day)
          || !Number.isFinite(Date.parse(checkpoint.day)) || new Date(checkpoint.day).toISOString().slice(0,10) !== checkpoint.day
          || typeof checkpoint.alreadyRewarded !== "boolean")
          throw new BadRequestException("Invalid mining workflow checkpoint");
        const current = await this.d1.getMiningAccrualCheckpoint(input.entityId);
        if (current.rewardCount < Number(checkpoint.rewardCount) || current.day < checkpoint.day)
          throw new BadRequestException("Mining workflow checkpoint requires reconciliation");
        if (String(subscription.status) !== "ACTIVE" || current.rewardCount > Number(checkpoint.rewardCount) || checkpoint.alreadyRewarded) {
          return {
            done: String(subscription.status) !== "ACTIVE", state: subscription.status,
            nextRunAt: subscription.endDate ?? new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
            result: {replayed:true, recoveredFromLedger:true},
          };
        }
      }
      const result: any = await this.mining.accrue(input.entityId);
      const current: any = await this.d1.getMiningSubscription(input.entityId);
      return {
        done: !current || String(current.status) !== "ACTIVE",
        state: current?.status ?? "UNKNOWN",
        nextRunAt:
          current?.endDate ??
          new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
        result,
      };
    }
    throw new BadRequestException("Unsupported mining workflow action");
  }

  private async loanCommand(
    input: WorkflowCommand,
    _payload: Record<string, unknown>,
  ): Promise<Record<string, unknown>> {
    const loan: any = await this.d1.getLoanApplication(input.entityId);
    if (!loan) throw new NotFoundException("Loan application not found");
    if (input.action === "schedule") {
      if (["REJECTED", "PAID"].includes(String(loan.status)))
        return { done: true, state: loan.status, loan };
      if (!loan.dueDate)
        throw new BadRequestException("Loan due date is unavailable");
      return {
        done: false,
        state: loan.status,
        dueAt: String(loan.dueDate),
        loan,
      };
    }
    if (input.action === "check-due") {
      const result = await this.loans.markOverdue();
      const current: any = await this.d1.getLoanApplication(input.entityId);
      return {
        done: ["OVERDUE", "PAID", "REJECTED"].includes(
          String(current?.status),
        ),
        state: current?.status ?? "UNKNOWN",
        result,
        loan: current,
      };
    }
    throw new BadRequestException("Unsupported loan workflow action");
  }
}
