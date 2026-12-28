import { miningResponseSchemas } from "./mining-response.schemas";
import {
  Controller,
  Post,
  Body,
  Get,
  Param,
  UseGuards,
  Req,
  Query,
  BadRequestException,
} from "@nestjs/common";
import { ApiBearerAuth, ApiOkResponse, ApiTags, ApiCreatedResponse, ApiConflictResponse, ApiQuery } from "@nestjs/swagger";
import { Role } from "../prisma/sqlite-client";
import type { AuthenticatedRequest } from "../auth/auth.types";
import { DevelopmentOnlyGuard } from "../auth/development-only.guard";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { AuthSurfaceGuard } from "../auth/auth-surface.guard";
import { RequireAuthSurface } from "../auth/auth-surface.decorator";
import { OwnershipGuard } from "../auth/ownership.guard";
import { Roles } from "../auth/roles.decorator";
import { RolesGuard } from "../auth/roles.guard";
import { AdminPermissionGuard } from "../admin/admin-permission.guard";
import { RequireAdminPermission } from "../admin/admin-permission.decorator";
import { MiningService } from "./mining.service";
import {
  CreateMiningPlanRequestDto,
  MiningSubscribeDto,
  MiningSubscriptionActionDto, miningPlanResponseSchema, miningSubscriptionResponseSchema} from "./mining.dto";

@ApiTags("Mining")
@Controller("mining")
export class MiningController {
  constructor(private readonly miningService: MiningService) {}

  @Get("plans")
  @ApiOkResponse({ schema: { type: "array", items: miningPlanResponseSchema } })
  async getPlans() {
    return this.miningService.getPlans();
  }

  @ApiBearerAuth()
  @Get("summary")
  @ApiOkResponse({
    description: "The authenticated user's mining subscription and reward totals.",
    schema: {
      type: "object",
      required: ["activeSubscriptions", "totalSubscriptions", "lockedPrincipal", "accruedRewards", "postedRewards"],
      properties: {
        activeSubscriptions: { type: "integer" },
        totalSubscriptions: { type: "integer" },
        lockedPrincipal: { type: "string" },
        accruedRewards: { type: "string" },
        postedRewards: { type: "string" },
        summaryCurrency: { type: "string" },
        unverifiedPrincipalCount: { type: "integer" },
        unverifiedRewardCount: { type: "integer" },
        assetTotals: { type: "array", items: { type: "object", required: ["asset", "lockedPrincipal", "accruedRewards", "postedRewards"],
          properties: { asset: { type: "string" }, lockedPrincipal: { type: "string" }, accruedRewards: { type: "string" }, postedRewards: { type: "string" } } } },
      },
    },
  })
  @UseGuards(JwtAuthGuard, AuthSurfaceGuard)
  @RequireAuthSurface("PUBLIC")
  async getSummary(@Req() request: AuthenticatedRequest) {
    return this.miningService.getSummary(request.user.userId);
  }

  @ApiBearerAuth()
  @Get("rewards/:userId")
  @UseGuards(JwtAuthGuard, AuthSurfaceGuard, OwnershipGuard)
  @RequireAuthSurface("PUBLIC")
  @ApiOkResponse({ schema: miningResponseSchemas.getRewards })
  async getRewards(
    @Param("userId") _userId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.miningService.getRewardHistory(request.user.userId);
  }

  @ApiBearerAuth()
  @Post("subscribe")
  @UseGuards(JwtAuthGuard, AuthSurfaceGuard)
  @RequireAuthSurface("PUBLIC")
  @ApiCreatedResponse({ schema: { ...miningSubscriptionResponseSchema, properties: { ...miningSubscriptionResponseSchema.properties, replayed: { type: "boolean" } } } })
  @ApiConflictResponse({description:"Original intent rejected or changed. A durable rejection includes code and auditId."})
  async subscribe(
    @Body() body: MiningSubscribeDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.miningService.subscribe(
      request.user.userId,
      body.planId,
      body.amount,
      body.idempotencyKey,
      body.expectedTerms,
    );
  }

  @ApiBearerAuth()
  @Get("subscription-status")
  @UseGuards(JwtAuthGuard, AuthSurfaceGuard)
  @RequireAuthSurface("PUBLIC")
  @ApiQuery({name:"idempotencyKey",required:true,type:String})
  @ApiOkResponse({schema:{type:"object",required:["state","idempotencyKey"],properties:{
    state:{type:"string",enum:["ACCEPTED","REJECTED","UNKNOWN"]},idempotencyKey:{type:"string"},
    planId:{type:"string"},referenceId:{type:"string"},auditId:{type:"string"},code:{type:"string"},message:{type:"string"},
  }}})
  async getSubscriptionStatus(@Query("idempotencyKey") key:string,@Req() request:AuthenticatedRequest) {
    if (typeof key !== "string" || !key.trim() || key.length>128) throw new BadRequestException("Original subscription key is required");
    return this.miningService.getSubscriptionOutcome(request.user.userId,key);
  }

  @ApiBearerAuth()
  @Get("my/:userId")
  @UseGuards(JwtAuthGuard, AuthSurfaceGuard, OwnershipGuard)
  @RequireAuthSurface("PUBLIC")
  @ApiOkResponse({ schema: { type: "array", items: miningSubscriptionResponseSchema } })
  async getMySubs(
    @Param("userId") _userId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.miningService.getUserSubscriptions(request.user.userId);
  }

  @ApiBearerAuth()
  @Post("redeem")
  @UseGuards(JwtAuthGuard, AuthSurfaceGuard)
  @RequireAuthSurface("PUBLIC")
  @ApiCreatedResponse({ schema: { ...miningSubscriptionResponseSchema, properties: { ...miningSubscriptionResponseSchema.properties, replayed: { type: "boolean" } } } })
  async redeem(
    @Body() body: MiningSubscriptionActionDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.miningService.redeemForUser(
      request.user.userId,
      body.subscriptionId,
      body.idempotencyKey,
    );
  }

  // Admin: Create Plan
  @ApiBearerAuth()
  @Post("admin/plan")
  @UseGuards(JwtAuthGuard, AuthSurfaceGuard, RolesGuard, AdminPermissionGuard)
  @RequireAuthSurface("ADMIN")
  @Roles(Role.ADMIN)
  @RequireAdminPermission("mining.edit")
  @ApiCreatedResponse({ schema: { ...miningPlanResponseSchema, required: [...miningPlanResponseSchema.required, "auditId", "ok"], properties: { ...miningPlanResponseSchema.properties, auditId: { type: "string" }, ok: {type:"boolean"}, replayed: { type: "boolean" } } } })
  @ApiConflictResponse({ description:"Original request differs or plan limit reached. CONFIGURATION_CHANGED with auditId is a durable rejection." })
  async createPlan(
    @Body() body: CreateMiningPlanRequestDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.miningService.createPlan({
      name: body.name,
      dailyYield: body.dailyYield,
      lockupPeriod: body.lockupPeriod,
      minDeposit: body.min,
      maxDeposit: body.max,
      currency: body.currency ?? "USDT",
      adminContext: {
        adminId: request.user.userId,
        reason: body.reason,
        idempotencyKey: body.idempotencyKey,
      },
    });
  }

  // Dev: Force Yield Distribution
  @ApiBearerAuth()
  @Post("admin/distribute")
  @UseGuards(JwtAuthGuard, AuthSurfaceGuard, RolesGuard, AdminPermissionGuard, DevelopmentOnlyGuard)
  @RequireAuthSurface("ADMIN")
  @Roles(Role.ADMIN)
  @RequireAdminPermission("mining.edit")
  @ApiCreatedResponse({ schema: {"oneOf": [{"type": "object","required": ["skipped"],"properties": {"skipped": {"type": "boolean","enum": [true]},"reason": {"type": "string"}}},{"type": "object","required": ["processed"],"properties": {"processed": {"type": "integer"},"failed": {"type": "integer"}}}]} })
  async forceDistribute() {
    return this.miningService.distributeRewards();
  }
}
