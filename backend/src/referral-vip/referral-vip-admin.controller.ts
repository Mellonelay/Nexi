import { referral_vip_adminResponseSchemas } from "./referral-vip-admin-response.schemas";
import { Body, Controller, Get, Post, Query, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiCreatedResponse, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Role } from '../prisma/sqlite-client';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { AuthSurfaceGuard } from '../auth/auth-surface.guard';
import { RequireAuthSurface } from '../auth/auth-surface.decorator';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import type { AuthenticatedRequest } from '../auth/auth.types';
import { AdminPermissionGuard } from '../admin/admin-permission.guard';
import { RequireAdminPermission } from '../admin/admin-permission.decorator';
import { AssignVipDto, ClearVipOverrideDto, InvalidateExternalDepositDto, UpdateReferralRewardPolicyDto, UpdateVipLevelDto, UpdateVipPolicyDto } from './referral-vip.dto';
import { ReferralVipService } from './referral-vip.service';

const vipLevelSchema = { type: 'object', required: ['id', 'level', 'name', 'threshold', 'benefits', 'enabled', 'createdAt', 'updatedAt'], properties: { id: { type: 'string' }, level: { type: 'integer' }, name: { type: 'string' }, threshold: { type: 'string' }, benefits: { type: 'object', nullable: true, additionalProperties: true }, enabled: { type: 'boolean' }, createdAt: { type: 'string' }, updatedAt: { type: 'string' } }, additionalProperties: true };
const vipStateSchema = { type: 'object', required: ['level', 'name', 'progress', 'threshold', 'benefits', 'evaluatedAt', 'qualifiedAt'], properties: { level: { type: 'integer' }, name: { type: 'string' }, progress: { type: 'string' }, threshold: { type: 'string' }, benefits: { type: 'object', nullable: true, additionalProperties: true }, evaluatedAt: { type: 'string', nullable: true }, qualifiedAt: { type: 'string', nullable: true } } };

@ApiTags('Admin Referral and VIP')
@ApiBearerAuth()
@Controller('admin')
@UseGuards(JwtAuthGuard, AuthSurfaceGuard, RolesGuard, AdminPermissionGuard)
@RequireAuthSurface('ADMIN')
@Roles(Role.ADMIN)
export class ReferralVipAdminController {
  constructor(private readonly service: ReferralVipService) {}

  @Get('referrals')
  @RequireAdminPermission('users.view')
  @ApiOperation({ summary: 'List referral identities and referral totals.' })
  @ApiOkResponse({ schema: referral_vip_adminResponseSchemas.referrals })
  referrals(@Query('limit') limit?: string, @Query('userCode') userCode?: string) {
    return this.service.adminReferralOverview(limit ? Number(limit) : 100, userCode === undefined ? undefined : Number(userCode));
  }

  @Get('vip/users')
  @ApiOkResponse({ description: "VIP customer state with qualification progress, next tier, and first-deposit referral decision.", schema: referral_vip_adminResponseSchemas.users })
  @RequireAdminPermission('users.view')
  @ApiOperation({ summary: 'List user VIP state.' })
  users(@Query('limit') limit?: string, @Query('userCode') userCode?: string) {
    return this.service.adminVipOverview(limit ? Number(limit) : 100, userCode === undefined ? undefined : Number(userCode));
  }

  @Get('vip/levels')
  @ApiOkResponse({ schema: { type: 'array', items: vipLevelSchema } })
  @RequireAdminPermission('users.view')
  @ApiOperation({ summary: 'List all VIP levels, including disabled levels.' })
  levels() {
    return this.service.listAllVipLevels();
  }

  @Post('vip/levels')
  @ApiCreatedResponse({ schema: { type: 'object', required: ['auditId', 'levels'], properties: { auditId: { type: 'string', format: 'uuid' }, levels: { type: 'array', items: vipLevelSchema } } } })
  @RequireAdminPermission('users.entitlements')
  @ApiOperation({ summary: 'Create or update a VIP level with an Admin audit record.' })
  upsertLevel(@Req() request: AuthenticatedRequest, @Body() body: UpdateVipLevelDto) {
    return this.service.adminUpsertVipLevel(request.user.userId, body);
  }

  @Get('vip/policy')
  @RequireAdminPermission('users.view')
  @ApiOkResponse({ description: "Configured VIP qualification policy; HTTP 200 has an empty body if the policy is absent or unreadable.", schema: referral_vip_adminResponseSchemas.vipPolicy })
  vipPolicy() { return this.service.getVipPolicy(); }

  @Post('vip/policy')
  @RequireAdminPermission('users.entitlements')
  @ApiCreatedResponse({ schema: {"type": "object","required": ["auditId","policy"],"properties": {"auditId": {"type": "string","format": "uuid"},"policy": {"type": "object","required": ["baseAsset"],"properties": {"baseAsset": {"type": "string"}}}}} })
  upsertVipPolicy(@Req() request: AuthenticatedRequest, @Body() body: UpdateVipPolicyDto) {
    return this.service.adminUpsertVipPolicy(request.user.userId, body);
  }

  @Get('referrals/reward-policy')
  @RequireAdminPermission('users.view')
  @ApiOkResponse({ description: "Configured referral reward policy; HTTP 200 has an empty body if the policy is absent or unreadable.", schema: referral_vip_adminResponseSchemas.referralRewardPolicy })
  referralRewardPolicy() { return this.service.getReferralRewardPolicy(); }

  @Post('referrals/reward-policy')
  @RequireAdminPermission('users.entitlements')
  @ApiCreatedResponse({ schema: {"type": "object","required": ["auditId","policy"],"properties": {"auditId": {"type": "string","format": "uuid"},"policy": {"type": "object","required": ["enabled","mode","value","asset","minimumFirstDeposit","baseAsset"],"properties": {"enabled": {"type": "boolean"},"mode": {"type": "string","enum": ["FIXED","PERCENT"]},"value": {"type": "string","nullable": true},"asset": {"type": "string","nullable": true},"minimumFirstDeposit": {"type": "string","nullable": true},"baseAsset": {"type": "string","nullable": true}}}}} })
  upsertReferralRewardPolicy(@Req() request: AuthenticatedRequest, @Body() body: UpdateReferralRewardPolicyDto) {
    return this.service.adminUpsertReferralRewardPolicy(request.user.userId, body);
  }

  @Post('deposits/invalidate')
  @ApiCreatedResponse({
    description: 'Completed audited invalidation. An exact replay returns the existing recovery status without repeating corrections.',
    schema: {
      type: 'object',
      required: ['depositRef', 'status', 'replayed'],
      properties: {
        depositRef: { type: 'string' },
        status: { type: 'string', enum: ['RECOVERED'] },
        replayed: { type: 'boolean' },
        auditId: { type: 'string', description: 'Present on initial completion.' },
        principalPostingId: { type: 'string', description: 'Present on initial completion.' },
        rewardPostingId: { type: 'string', nullable: true, description: 'Present on initial completion; null when no reward was recovered.' },
      },
    },
  })
  @RequireAdminPermission('ledger.adjust')
  @ApiOperation({ summary: 'Invalidate an external deposit and recover its credit and any referral reward through audited Ledger corrections.' })
  invalidateExternalDeposit(@Req() request: AuthenticatedRequest, @Body() body: InvalidateExternalDepositDto) {
    return this.service.adminInvalidateExternalDeposit(request.user.userId, body.sourceType, body.sourceId, body.reason);
  }

  @Post('vip/override/clear')
  @RequireAdminPermission('users.entitlements')
  @ApiCreatedResponse({ schema: referral_vip_adminResponseSchemas.clearVipOverride })
  clearVipOverride(@Req() request: AuthenticatedRequest, @Body() body: ClearVipOverrideDto) {
    return this.service.adminClearVipOverride(request.user.userId, body.userCode, body.reason);
  }

  @Post('vip/assign')
  @ApiCreatedResponse({ schema: { type: 'object', required: ['auditId', 'userCode', 'vip'], properties: { auditId: { type: 'string', format: 'uuid' }, userCode: { type: 'integer' }, vip: vipStateSchema } } })
  @RequireAdminPermission('users.entitlements')
  @ApiOperation({ summary: 'Assign a VIP level to a NEXI User ID with an Admin audit record.' })
  assign(@Req() request: AuthenticatedRequest, @Body() body: AssignVipDto) {
    return this.service.adminAssignVip(request.user.userId, body);
  }

}
