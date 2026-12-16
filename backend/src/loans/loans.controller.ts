import {
  Controller,
  Post,
  Body,
  Get,
  Param,
  Query,
  UseGuards,
  Req,
} from "@nestjs/common";
import { ApiBearerAuth, ApiTags, ApiOkResponse, ApiCreatedResponse} from "@nestjs/swagger";
import { Role } from "../prisma/sqlite-client";
import type { AuthenticatedRequest } from "../auth/auth.types";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { AuthSurfaceGuard } from "../auth/auth-surface.guard";
import { RequireAuthSurface } from "../auth/auth-surface.decorator";
import { OwnershipGuard } from "../auth/ownership.guard";
import { Roles } from "../auth/roles.decorator";
import { RolesGuard } from "../auth/roles.guard";
import { AdminPermissionGuard } from "../admin/admin-permission.guard";
import { RequireAdminPermission } from "../admin/admin-permission.decorator";
import { LoanService } from "./loans.service";
import {
  ApplyLoanDto,
  LoanLegacyAdminDecisionDto,
  LoanRepaymentDto, loanPlanResponseSchema, loanApplicationResponseSchema} from "./loans.dto";

@ApiTags("Loans")
@Controller("loans")
export class LoansController {
  constructor(private readonly loanService: LoanService) {}

  @Get("plans")
  @ApiOkResponse({ schema: { type: "array", items: loanPlanResponseSchema } })
  async getPlans() {
    return this.loanService.getActiveLoanPlans();
  }

  @ApiBearerAuth()
  @Post("apply")
  @UseGuards(JwtAuthGuard, AuthSurfaceGuard)
  @RequireAuthSurface("PUBLIC")
  @ApiCreatedResponse({ schema: { ...loanApplicationResponseSchema, properties: { ...loanApplicationResponseSchema.properties, auditId: { type: "string", nullable: true }, replayed: { type: "boolean" } } } })
  async apply(
    @Body() body: ApplyLoanDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.loanService.applyForLoan(
      request.user.userId,
      body.amount,
      body.duration,
      body.collateralImg,
      body.collateral,
      body.idempotencyKey,
      body.planId,
    );
  }

  @ApiBearerAuth()
  @Get("applications/by-intent")
  @UseGuards(JwtAuthGuard, AuthSurfaceGuard)
  @RequireAuthSurface("PUBLIC")
  @ApiOkResponse({ description: "Original owned loan application; HTTP 200 has an empty body when the original application is not yet persisted.", schema: loanApplicationResponseSchema })
  async getApplicationByIntent(
    @Query("idempotencyKey") idempotencyKey: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.loanService.getApplicationByIntent(request.user.userId, idempotencyKey);
  }

  @ApiBearerAuth()
  @Get("my/:userId")
  @UseGuards(JwtAuthGuard, AuthSurfaceGuard, OwnershipGuard)
  @RequireAuthSurface("PUBLIC")
  @ApiOkResponse({ schema: { type: "array", items: loanApplicationResponseSchema } })
  async getMyLoans(
    @Param("userId") _userId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.loanService.getUserLoans(request.user.userId);
  }

  // Admin Endpoints
  @ApiBearerAuth()
  @Get("admin/all")
  @UseGuards(JwtAuthGuard, AuthSurfaceGuard, RolesGuard, AdminPermissionGuard)
  @RequireAuthSurface("ADMIN")
  @Roles(Role.ADMIN)
  @RequireAdminPermission("loans.view")
  @ApiOkResponse({ schema: { type: "array", items: loanApplicationResponseSchema } })
  async getAllLoans() {
    return this.loanService.getAllLoans();
  }

  @ApiBearerAuth()
  @Post("admin/approve")
  @UseGuards(JwtAuthGuard, AuthSurfaceGuard, RolesGuard, AdminPermissionGuard)
  @RequireAuthSurface("ADMIN")
  @Roles(Role.ADMIN)
  @RequireAdminPermission("loans.edit")
  @ApiCreatedResponse({ schema: { ...loanApplicationResponseSchema, properties: { ...loanApplicationResponseSchema.properties, auditId: { type: "string", nullable: true }, replayed: { type: "boolean" } } } })
  async approve(
    @Body() body: LoanLegacyAdminDecisionDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.loanService.approveLoan(body.loanId, body.idempotencyKey, {
      adminId: request.user.userId,
      reason: body.reason,
    });
  }

  @ApiBearerAuth()
  @Post("admin/reject")
  @UseGuards(JwtAuthGuard, AuthSurfaceGuard, RolesGuard, AdminPermissionGuard)
  @RequireAuthSurface("ADMIN")
  @Roles(Role.ADMIN)
  @RequireAdminPermission("loans.edit")
  @ApiCreatedResponse({ schema: { ...loanApplicationResponseSchema, properties: { ...loanApplicationResponseSchema.properties, auditId: { type: "string", nullable: true }, replayed: { type: "boolean" } } } })
  async reject(
    @Body() body: LoanLegacyAdminDecisionDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.loanService.rejectLoan(body.loanId, body.idempotencyKey, {
      adminId: request.user.userId,
      reason: body.reason,
    });
  }

  @ApiBearerAuth()
  @Post("repay")
  @UseGuards(JwtAuthGuard, AuthSurfaceGuard)
  @RequireAuthSurface("PUBLIC")
  @ApiCreatedResponse({ schema: { ...loanApplicationResponseSchema, properties: { ...loanApplicationResponseSchema.properties, auditId: { type: "string", nullable: true }, replayed: { type: "boolean" } } } })
  async repay(
    @Body() body: LoanRepaymentDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.loanService.repay(
      request.user.userId,
      body.loanId,
      body.amount,
      body.idempotencyKey,
    );
  }
}
