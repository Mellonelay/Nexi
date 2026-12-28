import { adminResponseSchemas, monthlyLedgerTotalsSchema, adminDepositPageSchema, adminWithdrawalPageSchema, adminProfileCodeSchema } from "./admin-response.schemas";
import { miningPlanResponseSchema, miningSubscriptionResponseSchema } from "../mining/mining.dto";
import { binaryConfigurationListSchema, binaryGlobalConfigurationSchema, binaryGlobalConfigurationUpdateSchema, binaryConfigurationUpdateSchema } from "../binary/binary-configuration.schemas";
import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Header,
  Param,
  ParseIntPipe,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
  StreamableFile,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiConflictResponse,
  ApiBody,
  ApiConsumes,
  ApiCreatedResponse,
  ApiExtraModels,
  getSchemaPath,
  ApiNotFoundResponse,
  ApiForbiddenResponse,
  ApiOkResponse,
  ApiOperation,
  ApiQuery,
  ApiProduces,
  ApiResponse,
  ApiTags,
} from "@nestjs/swagger";
import { Role } from "../prisma/sqlite-client";
import { BinaryPositionResponseDto } from "../binary/binary.dto";
import { AdminService } from "./admin.service";
import { AdminWalletConfigurationService } from "./admin-wallet-configuration.service";
import { ADMIN_PERMISSION_KEYS, ADMIN_ROLE_DEFINITIONS } from "./admin-rbac";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { Roles } from "../auth/roles.decorator";
import { RolesGuard } from "../auth/roles.guard";
import { AuthSurfaceGuard } from "../auth/auth-surface.guard";
import { RequireAuthSurface } from "../auth/auth-surface.decorator";
import {
  AdminFinancialQueueQueryDto,
  CreateCurrencyDto,
  CreateDepositAddressDto,
  CreateWalletNetworkDto,
  UpdateWalletNetworkDto,
  UpdateDepositAddressStateDto,
  DisableDepositAddressDto,
  CreateLoanPlanDto,
  CreateMiningPlanDto,
  UpdateCurrencyDto,
  UpdateLoanPlanDto,
  UpdateMiningPlanDto,
  UpdateBinaryConfigurationDto,
  UpdateBinaryGlobalConfigurationDto,
  UpdateMarginConfigurationDto,
  UpdateSystemConfigDto,
  CreateGovernanceCommandDto,
  GovernanceDecisionDto,
  UpdateFeatureFlagDto,
  FinancialCorrectionDto,
  LedgerFreezeDto,
  SandboxControlDto,
  BinaryResearchDefaultDto,
  BinaryResearchPositionDto,
  AdminAuditQueryDto,
  AdminIncidentQueryDto,
  AdminIncidentAcknowledgeDto,
  AdminSendMessageDto,
  AdminPairMaintenanceDto,
  AdminKycDecisionDto,
  AdminFeedStatusDto,
  AdminAssetVisibilityDto,
  AdminNetworkVisibilityDto,
  CreateMaintenanceWindowDto,
  MaintenanceWindowQueryDto,
  CancelMaintenanceWindowDto,
} from "./admin.dto";
import type { AuthenticatedRequest } from "../auth/auth.types";
import { AdminPermissionGuard } from "./admin-permission.guard";

const marginConfigurationResponseSchema = {
  type: "object",
  required: ["maintenanceRatio", "leverages"],
  properties: {
    maintenanceRatio: { type: "number" },
    leverages: { type: "array", items: { type: "number" } },
  },
};

const pairMaintenanceResponseSchema = {
  type: "object",
  required: ["ok", "auditId", "status"],
  properties: {
    ok: { type: "boolean" },
    auditId: { type: "string" },
    status: { type: "string" },
  },
};
import { RequireAdminPermission } from "./admin-permission.decorator";
import { MiningService } from "../mining/mining.service";
import { LoanService } from "../loans/loans.service";
import { LoanAdminDecisionDto, loanPlanResponseSchema, loanApplicationResponseSchema} from "../loans/loans.dto";
import { MarketProviderRouterService } from "../market/market-provider-router.service";
import { KycService } from "../kyc/kyc.service";
import { CommunicationsService } from "../communications/communications.service";
import {
  SUPPORT_ATTACHMENT_MAX_BYTES,
  type SupportUpload,
} from "../communications/support-attachment-storage.service";
import {
  AdminMessageResponseDto,
  SupportAttachmentResponseDto,
} from "../communications/communications.dto";
import { AuthRateLimit } from "../auth/auth-rate-limit.decorator";
import { AuthRateLimitGuard } from "../auth/auth-rate-limit.guard";








@ApiExtraModels(BinaryPositionResponseDto)
@ApiTags("Admin Control Plane")
@ApiBearerAuth()
@Controller("admin")
@UseGuards(JwtAuthGuard, AuthSurfaceGuard, RolesGuard, AdminPermissionGuard)
@RequireAuthSurface("ADMIN")
@Roles(Role.ADMIN)
export class AdminController {
  constructor(
    private readonly adminService: AdminService,
    private readonly walletConfiguration: AdminWalletConfigurationService,
    private readonly miningService: MiningService,
    private readonly loanService: LoanService,
    private readonly marketProviders: MarketProviderRouterService,
    private readonly kycService: KycService,
    private readonly communications: CommunicationsService,
  ) {}

  @Get("me")
  @ApiOkResponse({
    description:
      "The authenticated Admin identity and effective role permissions.",
    schema: {
      type: "object",
      required: [
        "id",
        "email",
        "backendRole",
        "authSurface",
        "environment",
        "permissionModel",
        "roleId",
        "roleLabel",
        "effectivePermissions",
        "roleMappingStatus",
      ],
      properties: {
        id: { type: "string" },
        email: { type: "string" },
        backendRole: { type: "string" },
        authSurface: { type: "string" },
        environment: {
          type: "string",
          enum: ["DEVELOPMENT", "SANDBOX", "PRODUCTION"],
        },
        permissionModel: { type: "string", enum: ["ADMIN_ROLE_ASSIGNMENT"] },
        roleId: {
          type: "string",
          enum: Object.keys(ADMIN_ROLE_DEFINITIONS),
          nullable: true,
        },
        roleLabel: { type: "string", nullable: true },
        effectivePermissions: {
          type: "array",
          items: { type: "string", enum: [...ADMIN_PERMISSION_KEYS] },
        },
        roleMappingStatus: {
          type: "string",
          enum: ["ASSIGNED", "UNASSIGNED_ADMIN_REQUIRES_ROLE_ASSIGNMENT"],
        },
      },
    },
  })
  getAdminIdentity(@Req() request: AuthenticatedRequest) {
    return this.adminService.getAdminIdentity(request.user);
  }

  @Post("messages")
  @ApiCreatedResponse({
    type: AdminMessageResponseDto,
    description: "The persisted operator message and its audit reference.",
  })
  @RequireAdminPermission("messages.send")
  sendAdminMessage(
    @Body() body: AdminSendMessageDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.communications.sendAdminMessage(request.user.userId, body);
  }

  @Post("messages/:recipientId/attachments")
  @ApiConsumes("multipart/form-data")
  @ApiBody({
    schema: {
      type: "object",
      required: ["file"],
      properties: { file: { type: "string", format: "binary" } },
    },
  })
  @ApiCreatedResponse({ type: SupportAttachmentResponseDto })
  @RequireAdminPermission("messages.send")
  @UseGuards(AuthRateLimitGuard)
  @AuthRateLimit("message-attachment")
  @UseInterceptors(
    FileInterceptor("file", {
      limits: { fileSize: SUPPORT_ATTACHMENT_MAX_BYTES, files: 1 },
    }),
  )
  uploadAdminSupportAttachment(
    @Param("recipientId", ParseUUIDPipe) recipientId: string,
    @UploadedFile() file?: SupportUpload,
  ) {
    return this.communications.uploadAdminSupportAttachment(recipientId, file);
  }

  @Get("messages/:recipientId/attachments/:id")
  @ApiProduces("image/png", "image/jpeg", "image/webp", "application/pdf")
  @ApiOkResponse({
    schema: { type: "string", format: "binary" },
    description:
      "Private attachment for the specified customer's support conversation.",
  })
  @RequireAdminPermission("messages.view")
  @Header("X-Content-Type-Options", "nosniff")
  @Header("Cache-Control", "private, no-store")
  async getAdminSupportAttachment(
    @Param("recipientId", ParseUUIDPipe) recipientId: string,
    @Param("id", ParseUUIDPipe) id: string,
  ) {
    const { attachment, body } =
      await this.communications.getAdminSupportAttachment(recipientId, id);
    return new StreamableFile(body, {
      type: attachment.mimeType,
      disposition: `attachment; filename*=UTF-8''${encodeURIComponent(attachment.name)}`,
      length: attachment.size,
    });
  }

  @Get("roles")
  @ApiOkResponse({
    description:
      "Canonical Admin role definitions and their effective permissions.",
    schema: {
      type: "array",
      items: {
        type: "object",
        required: ["id", "label", "description", "permissions"],
        properties: {
          id: { type: "string", enum: Object.keys(ADMIN_ROLE_DEFINITIONS) },
          label: { type: "string" },
          description: { type: "string" },
          permissions: {
            type: "array",
            items: { type: "string", enum: [...ADMIN_PERMISSION_KEYS] },
          },
        },
      },
    },
  })
  @RequireAdminPermission("roles.view")
  listAdminRoleDefinitions() {
    return this.adminService.listAdminRoleDefinitions();
  }

  @Get("admins")
  @RequireAdminPermission("admins.view")
  @ApiOkResponse({ schema: adminResponseSchemas.listAdminAccounts })
  listAdminAccounts() {
    return this.adminService.listAdminAccounts();
  }

  @Get("admins/:id")
  @RequireAdminPermission("admins.view")
  @ApiOkResponse({ schema: adminResponseSchemas.getAdminAccount })
  getAdminAccount(@Param("id", ParseUUIDPipe) id: string) {
    return this.adminService.getAdminAccount(id);
  }

  @Get("audit")
  @RequireAdminPermission("audit.view")
  @ApiOkResponse({ schema: adminResponseSchemas.listAdminAudit })
  listAdminAudit(@Query() query: AdminAuditQueryDto) {
    return this.adminService.listAdminAudit(query);
  }

  @Get("incidents")
  @RequireAdminPermission("health.view")
  @ApiOkResponse({ schema: adminResponseSchemas.listIncidents })
  listIncidents(@Query() query: AdminIncidentQueryDto) {
    return this.adminService.listIncidents(query);
  }

  @Post("incidents/:id/acknowledge")
  @ApiOperation({ summary: "Acknowledge an operational incident" })
  @ApiResponse({
    status: 201,
    description: "Incident acknowledgement result with persisted audit receipt",
    schema: {
      type: "object",
      additionalProperties: true,
      required: ["ok","id","acknowledgedAt","acknowledgedBy","acknowledgementReason","acknowledgementIdempotencyKey","auditId","replayed"],
      properties: {
        ok: { type: "boolean", enum: [true] },
        id: { type: "string", format: "uuid" },
        acknowledgedAt: { type: "string", format: "date-time" },
        acknowledgedBy: { type: "string", format: "uuid" },
        acknowledgementReason: { type: "string" },
        acknowledgementIdempotencyKey: { type: "string" },
        auditId: { type: "string", format: "uuid", description: "Persisted AdminAuditLog receipt identifier" },
        replayed: { type: "boolean", description: "True when returning the original operation result" },
      },
    },
  })
  @ApiBadRequestResponse({ description: "Invalid acknowledgement request" })
  @ApiNotFoundResponse({ description: "Incident not found" })
  @ApiResponse({ status: 409, description: "Conflicting or unrecoverable acknowledgement replay; a verified competing winner has exact target, request key and winner audit receipt.", schema: { type:"object",properties:{code:{type:"string"},message:{type:"string"},target:{type:"string"},requestKey:{type:"string"},winnerAuditId:{type:"string"}} } })
  @RequireAdminPermission("health.acknowledge")
  acknowledgeIncident(
    @Param("id", ParseUUIDPipe) id: string,
    @Body() body: AdminIncidentAcknowledgeDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.adminService.acknowledgeIncident(id, request.user.userId, body);
  }

  @Get("maintenance-windows")
  @RequireAdminPermission("maintenance.view")
  @ApiOkResponse({ schema: adminResponseSchemas.listMaintenanceWindows })
  listMaintenanceWindows(@Query() query: MaintenanceWindowQueryDto) {
    return this.adminService.listMaintenanceWindows(query);
  }

  @Post("maintenance-windows")
  @ApiOperation({ summary: "Schedule a maintenance window" })
  @ApiResponse({
    status: 201,
    description: "Maintenance window result with persisted audit receipt",
    schema: {
      type: "object",
      additionalProperties: true,
      required: ["ok", "id", "auditId", "replayed"],
      properties: {
        ok: { type: "boolean" },
        id: { type: "string", format: "uuid" },
        auditId: { type: "string", format: "uuid", description: "Persisted AdminAuditLog receipt identifier" },
        replayed: { type: "boolean", description: "True when returning the original operation result" },
      },
    },
  })
  @ApiBadRequestResponse({ description: "Invalid maintenance window request" })
  @ApiResponse({ status: 409, description: "Conflicting or unrecoverable maintenance replay" })
  @RequireAdminPermission("maintenance.edit")
  createMaintenanceWindow(
    @Body() body: CreateMaintenanceWindowDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.adminService.createMaintenanceWindow({
      ...body,
      createdBy: request.user.userId,
    });
  }

  @Post("maintenance-windows/:id/cancel")
  @ApiOperation({ summary: "Cancel a maintenance window" })
  @ApiResponse({
    status: 201,
    description: "Maintenance cancellation result with persisted audit receipt",
    schema: {
      type: "object",
      additionalProperties: true,
      required: ["ok", "id", "auditId", "replayed"],
      properties: {
        ok: { type: "boolean" },
        id: { type: "string", format: "uuid" },
        auditId: { type: "string", format: "uuid", description: "Persisted AdminAuditLog receipt identifier" },
        replayed: { type: "boolean", description: "True when returning the original operation result" },
      },
    },
  })
  @ApiBadRequestResponse({
    description: "Invalid maintenance cancellation request",
  })
  @ApiNotFoundResponse({ description: "Maintenance window not found" })
  @ApiConflictResponse({ description: "Conflicting cancellation or unrecoverable replay. MAINTENANCE_ALREADY_CANCELLED includes exact request/target and the winning audit receipt.", schema: { type: "object", properties: { code: { type: "string" }, message: { type: "string" }, target: { type: "string" }, requestKey: { type: "string" }, winnerAuditId: { type: "string" } } } })
  @RequireAdminPermission("maintenance.edit")
  cancelMaintenanceWindow(
    @Param("id", ParseUUIDPipe) id: string,
    @Body() body: CancelMaintenanceWindowDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.adminService.cancelMaintenanceWindow(
      id,
      request.user.userId,
      body,
    );
  }

  // --- Dashboard ---
  @Get("stats")
  @ApiOkResponse({
    description: "Legacy aggregate summary. activeUsers counts user rows, not active sessions; totalVolume is the historical binary aggregate, not an authoritative Ledger balance.",
    schema: {
      type: "object",
      required: ["totalVolume", "activeUsers", "globalPayoutRate"],
      properties: {
        totalVolume: { oneOf: [{ type: "number" }, { type: "string" }] },
        activeUsers: { type: "integer", minimum: 0 },
        globalPayoutRate: { type: "number" },
      },
    },
  })
  @RequireAdminPermission("overview.view")
  getStats() {
    return this.adminService.getAdminStats();
  }

  @Get("system-config")
  @ApiOkResponse({
    description:
      "Admin configuration with binary timeframe and market summary data.",
    schema: {
      type: "object",
      required: ["status", "timeframes", "marketStats", "config"],
      properties: {
        status: { type: "string", enum: ["ok"] },
        timeframes: {
          type: "array",
          items: {
            type: "object",
            required: [
              "id",
              "name",
              "seconds",
              "payoutRate",
              "profitRatio",
              "lossRatio",
              "isActive",
            ],
            properties: {
              id: { type: "integer" },
              name: { type: "string" },
              seconds: { type: "integer" },
              payoutRate: { type: "string" },
              profitRatio: { type: "integer" },
              lossRatio: { type: "integer" },
              isActive: { type: "boolean" },
            },
          },
        },
        marketStats: {
          type: "array",
          items: {
            type: "object",
            required: ["category", "_count"],
            properties: {
              category: { type: "string" },
              _count: {
                type: "object",
                required: ["_all"],
                properties: { _all: { type: "integer" } },
                additionalProperties: { type: "integer" },
              },
            },
          },
        },
        config: { type: "object", additionalProperties: { type: "string" } },
      },
    },
  })
  @RequireAdminPermission("flags.view")
  getSystemConfig() {
    return this.adminService.getSystemConfig();
  }

  @Post("system-config")
  @RequireAdminPermission("flags.edit")
  @ApiCreatedResponse({ schema: adminResponseSchemas.updateSystemConfig })
  @ApiBadRequestResponse({ description: "Unsupported owner, invalid configuration or missing reviewed snapshot for a new request." })
  @ApiConflictResponse({ description: "An existing intent differs or the reviewed configuration changed. CONFIGURATION_CHANGED with an auditId is a durable rejection.", schema: { type: "object", properties: { code: { type: "string" }, message: { type: "string" }, auditId: { type: "string" } } } })
  updateSystemConfig(
    @Body() body: UpdateSystemConfigDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.adminService.updateSystemConfig(
      body.key,
      body.value,
      body.description,
      body.reason,
      request.user.userId,
      body.idempotencyKey,
      body.expectedValue,
    );
  }

  @Get("governance/commands")
  @RequireAdminPermission("approvals.view")
  @ApiOkResponse({ schema: adminResponseSchemas.listGovernanceCommands })
  listGovernanceCommands() {
    return this.adminService.listGovernanceCommands();
  }

  @Post("governance/commands")
  @RequireAdminPermission("approvals.view")
  @ApiCreatedResponse({ schema: adminResponseSchemas.createGovernanceCommand })
  createGovernanceCommand(
    @Body() body: CreateGovernanceCommandDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.adminService.createGovernanceCommand({
      ...body,
      requestedBy: request.user.userId,
    });
  }

  @Post("governance/commands/:id/approve")
  @ApiResponse({
    status: 201,
    description: "Governance decision with persisted audit receipt",
    schema: {
      type: "object",
      additionalProperties: true,
      properties: { auditId: { type: "string", format: "uuid", description: "Persisted AdminAuditLog receipt identifier" } },
    },
  })
  @ApiResponse({ status: 400, description: "Governance command is already in a different state" })
  @ApiResponse({ status: 403, description: "Requester cannot decide their own command" })
  @ApiNotFoundResponse({ description: "Governance command not found" })
  @ApiResponse({ status: 409, description: "Governance decision conflicts with its original request" })
  @RequireAdminPermission("approvals.decide")
  approveGovernanceCommand(
    @Param("id", ParseUUIDPipe) id: string,
    @Body() body: GovernanceDecisionDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.adminService.decideGovernanceCommand(
      id,
      request.user.userId,
      "APPROVED",
      body.reason,
    );
  }

  @Post("governance/commands/:id/reject")
  @ApiResponse({
    status: 201,
    description: "Governance decision with persisted audit receipt",
    schema: {
      type: "object",
      additionalProperties: true,
      properties: { auditId: { type: "string", format: "uuid", description: "Persisted AdminAuditLog receipt identifier" } },
    },
  })
  @ApiResponse({ status: 400, description: "Governance command is already in a different state" })
  @ApiResponse({ status: 403, description: "Requester cannot decide their own command" })
  @ApiNotFoundResponse({ description: "Governance command not found" })
  @ApiResponse({ status: 409, description: "Governance decision conflicts with its original request" })
  @RequireAdminPermission("approvals.decide")
  rejectGovernanceCommand(
    @Param("id", ParseUUIDPipe) id: string,
    @Body() body: GovernanceDecisionDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.adminService.decideGovernanceCommand(
      id,
      request.user.userId,
      "REJECTED",
      body.reason,
    );
  }

  @Get("feature-flags")
  @RequireAdminPermission("flags.view")
  @ApiOkResponse({ schema: adminResponseSchemas.listFeatureFlags })
  listFeatureFlags() {
    return this.adminService.listFeatureFlags();
  }

  @Post("feature-flags")
  @RequireAdminPermission("flags.edit")
  @ApiCreatedResponse({ schema: adminResponseSchemas.updateFeatureFlag })
  updateFeatureFlag(
    @Body() body: UpdateFeatureFlagDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.adminService.updateFeatureFlag({
      ...body,
      updatedBy: request.user.userId,
    });
  }

  @Get("financial-corrections/options/:userId")
  @RequireAdminPermission("ledger.adjust")
  @ApiOkResponse({ schema: {"type": "array","items": {"type": "object","required": ["asset","name","scopes"],"properties": {"asset": {"type": "string"},"name": {"type": "string"},"scopes": {"type": "array","items": {"type": "string"}}}}} })
  getFinancialCorrectionOptions(
    @Param("userId", ParseUUIDPipe) userId: string,
  ) {
    return this.adminService.getFinancialCorrectionOptions(userId);
  }

  @Post("financial-corrections")
  @RequireAdminPermission("ledger.adjust")
  @ApiCreatedResponse({ schema: adminResponseSchemas.applyFinancialCorrection })
  @ApiBadRequestResponse({ description: "Validation or terminal original-key rejection. Only FINANCIAL_CORRECTION_REJECTED with an auditId certifies a durable rejection.", schema: {
    type: "object", properties: { code: { type: "string" }, auditId: { type: "string" }, message: { oneOf: [{type:"string"},{type:"array",items:{type:"string"}}] } },
  } })
  applyFinancialCorrection(
    @Body() body: FinancialCorrectionDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.adminService.applyFinancialCorrection({
      ...body,
      adminId: request.user.userId,
    });
  }

  @Post("sandbox/controls")
  @RequireAdminPermission("sandbox.force")
  @ApiCreatedResponse({ schema: adminResponseSchemas.requestSandboxControl })
  requestSandboxControl(
    @Body() body: SandboxControlDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.adminService.requestSandboxControl({
      ...body,
      requestedBy: request.user.userId,
    });
  }

  @Post("sandbox/controls/:id/execute")
  @RequireAdminPermission("sandbox.force")
  @ApiCreatedResponse({ description: "Non-production sandbox command execution receipt; production rejects the operation.", schema: adminResponseSchemas.executeSandboxControl })
  executeSandboxControl(
    @Param("id", ParseUUIDPipe) id: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.adminService.executeSandboxControl(id, request.user.userId);
  }

  // --- Users ---
  @Get("users")
  @RequireAdminPermission("users.view")
  @ApiOkResponse({ schema: adminResponseSchemas.getUsers })
  getUsers() {
    return this.adminService.getUsers();
  }

  @Post("users/:id/ledger-freeze")
  @RequireAdminPermission("ledger.freeze")
  @ApiCreatedResponse({ schema: adminResponseSchemas.setUserLedgerFreeze })
  setUserLedgerFreeze(
    @Param("id", ParseUUIDPipe) id: string,
    @Body() body: LedgerFreezeDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.adminService.setUserLedgerFreeze({
      ...body,
      userId: id,
      adminId: request.user.userId,
    });
  }

  @Patch("users/:id/binary-research-default")
  @RequireAdminPermission("binary.edit")
  @ApiOkResponse({ schema: adminResponseSchemas.setBinaryResearchDefault })
  setBinaryResearchDefault(
    @Param("id", ParseUUIDPipe) id: string,
    @Body() body: BinaryResearchDefaultDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.adminService.setBinaryResearchDefault({
      userId: id,
      mode: body.mode,
      expectedMode: body.expectedMode,
      idempotencyKey: body.idempotencyKey,
      adminId: request.user.userId,
    });
  }

  @Patch("binary/positions/:id/research-control")
  @RequireAdminPermission("binary.edit")
  @ApiOkResponse({ schema: adminResponseSchemas.setBinaryResearchPositionOverride })
  setBinaryResearchPositionOverride(
    @Param("id", ParseUUIDPipe) id: string,
    @Body() body: BinaryResearchPositionDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.adminService.setBinaryResearchPositionOverride({
      positionId: id,
      mode: body.mode,
      expectedVersion: body.expectedVersion,
      idempotencyKey: body.idempotencyKey,
      adminId: request.user.userId,
    });
  }

  @Get("kyc")
  @RequireAdminPermission("kyc.view")
  @ApiOkResponse({ schema: adminResponseSchemas.getKycReviews })
  getKycReviews() {
    return this.adminService.getKycReviews();
  }

  @Get("kyc/:userId/evidence/:side")
  @ApiQuery({
    name: "attemptId",
    required: false,
    schema: { type: "string", format: "uuid" },
    description: "Review attempt whose private evidence is requested.",
  })
  @RequireAdminPermission("kyc.view")
  @Header("Cache-Control", "private, no-store")
  @Header("X-Content-Type-Options", "nosniff")
  @ApiProduces("image/png", "image/jpeg", "image/webp", "application/pdf")
  @ApiOkResponse({
    description: "Private KYC evidence returned as a non-JSON attachment.",
    schema: { type: "string", format: "binary" },
  })
  async getKycEvidence(
    @Param("userId", ParseUUIDPipe) userId: string,
    @Param("side") side: string,
    @Query("attemptId") attemptId?: string,
  ) {
    if (side !== "front" && side !== "back") {
      throw new BadRequestException("Evidence side must be front or back");
    }
    const evidence = await this.kycService.getAdminEvidence(userId, side, attemptId);
    return new StreamableFile(evidence.body, {
      type: evidence.contentType,
      disposition: 'attachment; filename="kyc-evidence"',
    });
  }

  @Post("kyc/decision")
  @RequireAdminPermission("kyc.decide")
  @ApiCreatedResponse({ schema: adminResponseSchemas.decideKyc })
  decideKyc(
    @Body() body: AdminKycDecisionDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.adminService.decideKyc({
      ...body,
      adminId: request.user.userId,
    });
  }

  @Get("sessions")
  @RequireAdminPermission("sessions.view")
  @ApiOkResponse({ schema: adminResponseSchemas.getAuthSessions })
  getAuthSessions() {
    return this.adminService.getAuthSessions();
  }

  @Post("sessions/:id/revoke")
  @RequireAdminPermission("sessions.revoke")
  @ApiCreatedResponse({ description: "Persisted session revocation and audit receipt", schema: { type: "object", required: ["ok", "auditId"], properties: { ok: { type: "boolean" }, auditId: { type: "string", format: "uuid" } } } })
  revokeAuthSession(
    @Param("id", ParseUUIDPipe) id: string,
    @Body() body: AdminIncidentAcknowledgeDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.adminService.revokeAuthSession(
      id,
      request.user.userId,
      body.reason,
      body.idempotencyKey,
    );
  }

  @Post("users/:id/sessions/revoke")
  @RequireAdminPermission("sessions.revoke")
  @ApiCreatedResponse({ description: "Persisted original session revocation and audit receipt", schema: { type: "object", required: ["ok", "auditId", "count", "userId", "replayed"], properties: { ok: { type: "boolean" }, auditId: { type: "string", format: "uuid" }, count: { type: "integer", minimum: 0 }, userId: { type: "string", format: "uuid" }, replayed: { type: "boolean" } } } })
  @ApiConflictResponse({ description: "The original revocation receipt cannot be reconciled with this request." })
  revokeUserSessions(
    @Param("id", ParseUUIDPipe) id: string,
    @Body() body: AdminIncidentAcknowledgeDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.adminService.revokeUserSessions(
      id,
      request.user.userId,
      body.reason,
      body.idempotencyKey,
    );
  }

  // --- Crypto / Currency ---
  @Get("currencies")
  @RequireAdminPermission("assets.view")
  @ApiOkResponse({ schema: adminResponseSchemas.getCurrencies })
  getCurrencies() {
    return this.adminService.getCurrencies();
  }

  @Get("market/assets")
  @RequireAdminPermission("assets.view")
  @ApiOkResponse({ schema: adminResponseSchemas.getMarketAssets })
  getMarketAssets() {
    return this.adminService.getMarketAssets();
  }

  @Post("market/assets/visibility")
  @RequireAdminPermission("assets.edit")
  @ApiCreatedResponse({
    schema: {
      type: "object",
      required: ["ok", "auditId", "status"],
      properties: {
        ok: { type: "boolean", enum: [true] },
        auditId: { type: "string", format: "uuid" },
        status: { type: "string", enum: ["ACTIVE", "MAINTENANCE"] },
      },
    },
  })
  setMarketAssetVisibility(
    @Body() body: AdminAssetVisibilityDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.adminService.setMarketAssetVisibility({
      ...body,
      adminId: request.user.userId,
    });
  }

  @Get("market/networks")
  @RequireAdminPermission("networks.view")
  @ApiOkResponse({ schema: adminResponseSchemas.getMarketNetworks })
  getMarketNetworks() {
    return this.adminService.getMarketNetworks();
  }

  @Post("market/networks/visibility")
  @RequireAdminPermission("networks.edit")
  @ApiCreatedResponse({
    schema: {
      type: "object",
      required: ["ok", "auditId", "status"],
      properties: {
        ok: { type: "boolean", enum: [true] },
        auditId: { type: "string", format: "uuid" },
        status: { type: "string" },
      },
    },
  })
  setMarketNetworkVisibility(
    @Body() body: AdminNetworkVisibilityDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.adminService.setMarketNetworkVisibility({
      ...body,
      adminId: request.user.userId,
    });
  }

  @Get("market/feeds")
  @RequireAdminPermission("feeds.view")
  @ApiOkResponse({ schema: adminResponseSchemas.getMarketFeeds })
  getMarketFeeds() {
    return this.adminService.getMarketFeeds();
  }

  @Get("market/runtime")
  @RequireAdminPermission("feeds.view")
  @ApiOkResponse({ schema: adminResponseSchemas.getMarketRuntime })
  getMarketRuntime() {
    return this.marketProviders.currentStatus();
  }

  @Post("market/feeds/status")
  @RequireAdminPermission("feeds.edit")
  @ApiCreatedResponse({ schema: adminResponseSchemas.setMarketFeedStatus })
  setMarketFeedStatus(
    @Body() body: AdminFeedStatusDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.adminService.setMarketFeedStatus({
      ...body,
      adminId: request.user.userId,
    });
  }

  @Get("spot/pairs")
  @RequireAdminPermission("spot.view")
  @ApiOkResponse({ schema: adminResponseSchemas.getSpotPairs })
  getSpotPairs() {
    return this.adminService.getSpotPairs();
  }

  @Get("spot/orders")
  @RequireAdminPermission("spot.view")
  @ApiOkResponse({ schema: adminResponseSchemas.getSpotOrders })
  getSpotOrders() {
    return this.adminService.getSpotOrders();
  }

  @Get("spot/margin/config")
  @ApiOkResponse({ schema: marginConfigurationResponseSchema })
  @RequireAdminPermission("spot.view")
  getMarginConfiguration() {
    return this.adminService.getMarginConfiguration();
  }

  @Post("spot/margin/config")
  @ApiCreatedResponse({ schema: marginConfigurationResponseSchema })
  @ApiBadRequestResponse({
    description: "Invalid isolated margin configuration.",
  })
  @RequireAdminPermission("spot.edit")
  updateMarginConfiguration(
    @Body() body: UpdateMarginConfigurationDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.adminService.updateMarginConfiguration(
      body,
      request.user.userId,
    );
  }

  @Post("spot/orders/:id/cancel")
  @ApiCreatedResponse({
    schema: {
      type: "object",
      required: ["ok", "auditId", "state", "replayed", "acceptedKey", "acceptedActor", "acceptedTarget"],
      properties: {
        ok: { type: "boolean", enum: [true] },
        acceptedKey:{type:"string"},acceptedActor:{type:"string"},acceptedTarget:{type:"string"},
        auditId: { type: "string" },
        state: { type: "string" },
        replayed: { type: "boolean" },
      },
    },
  })
  @ApiBadRequestResponse({ description: "The cancellation request is invalid or cannot be reconciled with the order state." })
  @ApiNotFoundResponse({ description: "Spot order not found." })
  @ApiResponse({status:409,description:"Unresolved or verified competing terminal state",schema:{type:"object",properties:{code:{type:"string"},message:{type:"string"},target:{type:"string"},requestKey:{type:"string"},winnerState:{type:"string"},winnerReceiptId:{type:"string"},receiptKind:{type:"string"}}}})
  @RequireAdminPermission("spot.cancel_order")
  cancelAdminSpotOrder(
    @Param("id", ParseUUIDPipe) id: string,
    @Body() body: AdminIncidentAcknowledgeDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.adminService.cancelAdminSpotOrder(
      id,
      request.user.userId,
      body.reason,
      body.idempotencyKey,
    );
  }

  @Post("spot/pairs/maintenance")
  @ApiCreatedResponse({ schema: pairMaintenanceResponseSchema })
  @ApiBadRequestResponse({ description: "A maintenance reason is required." })
  @ApiNotFoundResponse({ description: "Spot pair not found." })
  @RequireAdminPermission("spot.pause")
  setSpotPairMaintenance(
    @Body() body: AdminPairMaintenanceDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.adminService.setSpotPairMaintenance(
      body.symbol,
      body.enabled,
      request.user.userId,
      body.reason,
      body.idempotencyKey,
    );
  }

  @Get("binary/positions")
  @ApiOkResponse({ description: "Binary positions with accepted terms and outcome provenance.", schema: { type: "array", items: { allOf: [{ $ref: getSchemaPath(BinaryPositionResponseDto) }, { type: "object", required: ["userCode"], properties: { userCode: adminProfileCodeSchema } }] } } })
  @RequireAdminPermission("binary.view")
  getBinaryPositions() {
    return this.adminService.getBinaryPositions();
  }

  @Get("binary/settlements")
  @RequireAdminPermission("settlements.view")
  @ApiOkResponse({ schema: adminResponseSchemas.getBinarySettlements })
  getBinarySettlements() {
    return this.adminService.getAdminSettlements();
  }

  @Post("binary/positions/:id/settle")
  @RequireAdminPermission("binary.settle")
  @ApiCreatedResponse({ description: "Settlement or deferred readback with audit receipt. ok is false until a WIN or LOSS is finalized.", schema: adminResponseSchemas.settleBinaryPosition })
  settleBinaryPosition(
    @Param("id", ParseUUIDPipe) id: string,
    @Body() body: AdminIncidentAcknowledgeDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.adminService.settleAdminBinaryPosition(
      id,
      request.user.userId,
      body.reason,
      body.idempotencyKey,
    );
  }

  @Post("binary/pairs/maintenance")
  @ApiCreatedResponse({ schema: pairMaintenanceResponseSchema })
  @ApiBadRequestResponse({ description: "A maintenance reason is required." })
  @ApiNotFoundResponse({ description: "Binary market pair not found." })
  @RequireAdminPermission("binary.edit")
  setBinaryPairMaintenance(
    @Body() body: AdminPairMaintenanceDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.adminService.setBinaryPairMaintenance(
      body.symbol,
      body.enabled,
      request.user.userId,
      body.reason,
      body.idempotencyKey,
    );
  }

  @Get("wallets")
  @RequireAdminPermission("wallets.view")
  @ApiOkResponse({ schema: adminResponseSchemas.getAdminWallets })
  getAdminWallets() {
    return this.adminService.getAdminWallets();
  }

  @Get("ledger")
  @RequireAdminPermission("ledger.view")
  @ApiOkResponse({ schema: adminResponseSchemas.getAdminLedger })
  getAdminLedger() {
    return this.adminService.getAdminLedger();
  }

  @Get("deposits/:id/proof")
  @RequireAdminPermission("deposits.view")
  @Header("Cache-Control", "private, no-store")
  @Header("X-Content-Type-Options", "nosniff")
  @ApiProduces("image/png", "image/jpeg", "image/gif", "image/webp")
  @ApiOkResponse({
    description: "Private customer deposit proof returned to an authorized Admin reviewer.",
    schema: { type: "string", format: "binary" },
  })
  async getAdminDepositProof(@Param("id", ParseUUIDPipe) id: string) {
    const proof = await this.adminService.getAdminDepositProof(id);
    return new StreamableFile(proof.body, {
      type: proof.contentType,
      disposition: 'inline; filename="deposit-proof"',
      length: proof.body.length,
    });
  }

  @Get("deposits/monthly-totals")
  @RequireAdminPermission("deposits.view")
  @ApiOkResponse({ schema: monthlyLedgerTotalsSchema })
  getDepositMonthlyTotals() {
    return this.adminService.getMonthlyLedgerTotals("deposit");
  }

  @Get("deposits/page")
  @RequireAdminPermission("deposits.view")
  @ApiOkResponse({schema:adminDepositPageSchema})
  getAdminDepositPage(@Query() query:AdminFinancialQueueQueryDto) {
    return this.adminService.getAdminDepositPage(query);
  }

  @Get("deposits")
  @RequireAdminPermission("deposits.view")
  @ApiOkResponse({ schema: adminResponseSchemas.getAdminDeposits })
  getAdminDeposits() {
    return this.adminService.getAdminDeposits();
  }

  @Get("deposit-claims")
  @RequireAdminPermission("deposits.view")
  @ApiOkResponse({ schema: adminResponseSchemas.getAdminDepositClaims })
  getAdminDepositClaims() {
    return this.adminService.getAdminDepositClaims();
  }

  @Post("deposit-claims/:id/confirm")
  @RequireAdminPermission("deposits.confirm")
  @ApiCreatedResponse({
    description: "Approved deposit claim and replay indicator.",
    schema: {
      type: "object",
      required: ["claim", "auditId", "replayed"],
      properties: {
        claim: { type: "object", additionalProperties: true },
        auditId: { type: "string", format: "uuid" },
        replayed: { type: "boolean" },
      },
    },
  })
  confirmDepositClaim(
    @Param("id", ParseUUIDPipe) id: string,
    @Body() body: AdminIncidentAcknowledgeDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.adminService.confirmDepositClaim(
      id,
      request.user.userId,
      body.reason,
      body.idempotencyKey,
    );
  }

  @Post("deposit-claims/:id/credit")
  @RequireAdminPermission("deposits.confirm")
  @ApiCreatedResponse({
    description: "Credited deposit claim and replay indicator.",
    schema: {
      type: "object",
      required: ["claim", "auditId", "replayed"],
      properties: {
        claim: { type: "object", additionalProperties: true },
        auditId: { type: "string", format: "uuid" },
        replayed: { type: "boolean" },
      },
    },
  })
  creditDepositClaim(
    @Param("id", ParseUUIDPipe) id: string,
    @Body() body: AdminIncidentAcknowledgeDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.adminService.creditDepositClaim(
      id,
      request.user.userId,
      body.reason,
      body.idempotencyKey,
    );
  }

  @Post("deposit-claims/:id/reject")
  @RequireAdminPermission("deposits.confirm")
  @ApiCreatedResponse({
    description: "Rejected deposit claim and replay indicator.",
    schema: {
      type: "object",
      required: ["claim", "auditId", "replayed"],
      properties: {
        claim: { type: "object", additionalProperties: true },
        auditId: { type: "string", format: "uuid" },
        replayed: { type: "boolean" },
      },
    },
  })
  rejectDepositClaim(
    @Param("id", ParseUUIDPipe) id: string,
    @Body() body: AdminIncidentAcknowledgeDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.adminService.rejectDepositClaim(
      id,
      request.user.userId,
      body.reason,
      body.idempotencyKey,
    );
  }

  @Post("deposits/:id/confirm")
  @RequireAdminPermission("deposits.confirm")
  @ApiCreatedResponse({ description: "Returns the manual claim or observed deposit result according to the existing persisted record type.", schema: adminResponseSchemas.confirmAdminDeposit })
  confirmAdminDeposit(
    @Param("id", ParseUUIDPipe) id: string,
    @Body() body: AdminIncidentAcknowledgeDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.adminService.confirmAdminDeposit(
      id,
      request.user.userId,
      body.reason,
      body.idempotencyKey,
    );
  }

  @Post("deposits/:id/credit")
  @RequireAdminPermission("deposits.confirm")
  @ApiCreatedResponse({ description: "Returns the manual claim or observed deposit result according to the existing persisted record type.", schema: adminResponseSchemas.creditAdminDeposit })
  creditAdminDeposit(
    @Param("id", ParseUUIDPipe) id: string,
    @Body() body: AdminIncidentAcknowledgeDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.adminService.creditAdminDeposit(
      id,
      request.user.userId,
      body.reason,
      body.idempotencyKey,
    );
  }

  @Post("deposits/:id/fail")
  @RequireAdminPermission("deposits.confirm")
  @ApiCreatedResponse({ description: "Returns the manual claim or observed deposit result according to the existing persisted record type.", schema: adminResponseSchemas.failAdminDeposit })
  failAdminDeposit(
    @Param("id", ParseUUIDPipe) id: string,
    @Body() body: AdminIncidentAcknowledgeDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.adminService.failAdminDeposit(
      id,
      request.user.userId,
      body.reason,
      body.idempotencyKey,
    );
  }

  @Get("withdrawals/monthly-totals")
  @RequireAdminPermission("withdrawals.view")
  @ApiOkResponse({ schema: monthlyLedgerTotalsSchema })
  getWithdrawalMonthlyTotals() {
    return this.adminService.getMonthlyLedgerTotals("withdrawal");
  }

  @Get("withdrawals/page")
  @RequireAdminPermission("withdrawals.view")
  @ApiOkResponse({schema:adminWithdrawalPageSchema})
  getAdminWithdrawalPage(@Query() query:AdminFinancialQueueQueryDto) {
    return this.adminService.getAdminWithdrawalPage(query);
  }

  @Get("withdrawals")
  @ApiOkResponse({
    description: "Withdrawal rows include approvalPostingExists, derived from the internal ledger approval posting. A false value means the approval record alone does not establish an internal deduction.",
    schema: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: true,
        required: ["userCode"],
        properties: {
          userCode: adminProfileCodeSchema,
          approvalPostingExists: {
            type: "boolean",
            description: "True only when a final internal approval debit posting exists for this withdrawal.",
          },
        },
      },
    },
  })
  @RequireAdminPermission("withdrawals.view")
  getAdminWithdrawals() {
    return this.adminService.getAdminWithdrawals();
  }

  @Post("withdrawals/:id/approve")
  @ApiResponse({
    status: 201,
    description:
      "Approved withdrawal and persisted Admin audit receipt. A successful response requires exactly one matching internal approval Ledger posting; it does not confirm an external payment.",
    schema: {
      type: "object",
      required: ["ok", "withdrawal", "replayed", "auditId", "acceptedKey", "acceptedActor", "acceptedTarget"],
      properties: {
        ok:{type:"boolean",enum:[true]},acceptedKey:{type:"string"},acceptedActor:{type:"string"},acceptedTarget:{type:"string"},
        withdrawal: {
          type: "object",
          description: "Persisted withdrawal in the APPROVED state.",
          additionalProperties: true,
        },
        replayed: {
          type: "boolean",
          description:
            "True when the original idempotent decision receipt is returned without a second debit.",
        },
        auditId: {
          type: "string",
          description: "Persisted AdminAuditLog receipt identifier.",
        },
      },
    },
  })
  @ApiResponse({
    status: 400,
    description: "The reason or idempotency key is invalid or conflicts with the original decision.",
  })
  @ApiResponse({ status: 403, description: "The Admin principal lacks withdrawals.approve." })
  @ApiResponse({ status: 404, description: "Withdrawal request not found." })
  @ApiResponse({
    status: 409,
    schema:{type:"object",properties:{code:{type:"string"},message:{type:"string"},target:{type:"string"},requestKey:{type:"string"},winnerState:{type:"string"},winnerAuditId:{type:"string"}}},
    description:
      "The request is not actionable, the original approval audit is ambiguous, or no unique matching internal approval posting exists.",
  })
  @RequireAdminPermission("withdrawals.approve")
  approveAdminWithdrawal(
    @Param("id", ParseUUIDPipe) id: string,
    @Body() body: AdminIncidentAcknowledgeDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.adminService.decideAdminWithdrawal(
      id,
      "approved",
      request.user.userId,
      body.reason,
      body.idempotencyKey,
    );
  }

  @Post("withdrawals/:id/reject")
  @ApiResponse({
    status: 201,
    description:
      "Rejected withdrawal and persisted Admin audit receipt. A successful rejection releases the original internal reservation; it does not report or require an external payment.",
    schema: {
      type: "object",
      required: ["ok", "withdrawal", "replayed", "auditId", "acceptedKey", "acceptedActor", "acceptedTarget"],
      properties: {
        ok:{type:"boolean",enum:[true]},acceptedKey:{type:"string"},acceptedActor:{type:"string"},acceptedTarget:{type:"string"},
        withdrawal: {
          type: "object",
          description: "Persisted withdrawal in the REJECTED state.",
          additionalProperties: true,
        },
        replayed: {
          type: "boolean",
          description:
            "True when the original idempotent rejection receipt is returned without another release.",
        },
        auditId: {
          type: "string",
          description: "Persisted AdminAuditLog receipt identifier.",
        },
      },
    },
  })
  @ApiResponse({
    status: 400,
    description: "The reason or idempotency key is invalid or conflicts with the original decision.",
  })
  @ApiResponse({ status: 403, description: "The Admin principal lacks withdrawals.approve." })
  @ApiResponse({ status: 404, description: "Withdrawal request not found." })
  @ApiResponse({
    status: 409,
    schema:{type:"object",properties:{code:{type:"string"},message:{type:"string"},target:{type:"string"},requestKey:{type:"string"},winnerState:{type:"string"},winnerAuditId:{type:"string"}}},
    description:
      "The request is not actionable, its original release posting or audit receipt is missing, or the release is ambiguous.",
  })
  @RequireAdminPermission("withdrawals.approve")
  rejectAdminWithdrawal(
    @Param("id", ParseUUIDPipe) id: string,
    @Body() body: AdminIncidentAcknowledgeDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.adminService.decideAdminWithdrawal(
      id,
      "rejected",
      request.user.userId,
      body.reason,
      body.idempotencyKey,
    );
  }

  @Get("announcements")
  @RequireAdminPermission("announcements.view")
  @ApiOkResponse({ schema: adminResponseSchemas.getAdminAnnouncements })
  getAdminAnnouncements() {
    return this.adminService.getAdminAnnouncements();
  }

  @Post("currencies")
  @RequireAdminPermission("deposit_wallet.edit")
  @ApiCreatedResponse({ schema: adminResponseSchemas.createCurrency })
  createCurrency(
    @Body() body: CreateCurrencyDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.walletConfiguration.createCurrency(body, request.user.userId);
  }

  @Patch("currencies/:id")
  @RequireAdminPermission("deposit_wallet.edit")
  @ApiOkResponse({ schema: adminResponseSchemas.updateCurrency })
  updateCurrency(
    @Param("id", ParseIntPipe) id: number,
    @Body() body: UpdateCurrencyDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.adminService.updateCurrency(id, body, request.user.userId);
  }

  @Post("currencies/:id/address")
  @RequireAdminPermission("deposit_wallet.edit")
  @ApiCreatedResponse({ schema: adminResponseSchemas.addDepositAddress })
  addDepositAddress(
    @Param("id", ParseIntPipe) id: number,
    @Body() body: CreateDepositAddressDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.adminService.addDepositAddress(
      id,
      body.network,
      body.address,
      body.label,
      request.user.userId,
      body.reason,
      body.idempotencyKey,
    );
  }

  @Post("address/:id/disable")
  @RequireAdminPermission("deposit_wallet.edit")
  @ApiCreatedResponse({ schema: adminResponseSchemas.deleteDepositAddress })
  deleteDepositAddress(
    @Param("id", ParseUUIDPipe) id: string,
    @Body() body: DisableDepositAddressDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.adminService.deleteDepositAddress(
      id, request.user.userId, body.reason, body.idempotencyKey, body.expectedConfiguration,
    );
  }

  @Get("wallet-networks")
  @RequireAdminPermission("assets.view")
  @ApiOkResponse({ schema: adminResponseSchemas.getWalletNetworks })
  getWalletNetworks() {
    return this.walletConfiguration.getWalletNetworks();
  }

  @Post("wallet-networks")
  @RequireAdminPermission("deposit_wallet.edit")
  @ApiCreatedResponse({ schema: adminResponseSchemas.createWalletNetwork })
  createWalletNetwork(
    @Body() body: CreateWalletNetworkDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.walletConfiguration.createWalletNetwork(
      body,
      request.user.userId,
    );
  }

  @Patch("wallet-networks/:id")
  @RequireAdminPermission("deposit_wallet.edit")
  @ApiOkResponse({ schema: adminResponseSchemas.updateWalletNetwork })
  updateWalletNetwork(
    @Param("id", ParseUUIDPipe) id: string,
    @Body() body: UpdateWalletNetworkDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.walletConfiguration.updateWalletNetwork(
      id,
      body,
      request.user.userId,
    );
  }

  @Patch("address/:id/state")
  @RequireAdminPermission("deposit_wallet.edit")
  @ApiOkResponse({ schema: adminResponseSchemas.updateDepositAddressState })
  updateDepositAddressState(
    @Param("id", ParseUUIDPipe) id: string,
    @Body() body: UpdateDepositAddressStateDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.walletConfiguration.setDepositAddressState(
      id,
      body,
      request.user.userId,
    );
  }

  // --- Mining Plans ---
  @Get("mining-plans")
  @RequireAdminPermission("mining.view")
  @ApiOkResponse({ schema: { type: "array", items: miningPlanResponseSchema } })
  getMiningPlans() {
    return this.adminService.getMiningPlans();
  }

  @Post("mining-plans")
  @RequireAdminPermission("mining.edit")
  @ApiCreatedResponse({ schema: adminResponseSchemas.createMiningPlan })
  @ApiConflictResponse({ description: "Original request differs or plan review no longer qualifies. CONFIGURATION_CHANGED with auditId is a durable rejection.", schema: { type:"object",properties:{ code:{type:"string"},message:{type:"string"},auditId:{type:"string"} } } })
  createMiningPlan(
    @Req() request: AuthenticatedRequest,
    @Body() body: CreateMiningPlanDto,
  ) {
    const { reason, idempotencyKey, ...plan } = body;
    return this.adminService.createMiningPlan(plan, {
      adminId: request.user.userId,
      reason,
      idempotencyKey,
    });
  }

  @Patch("mining-plans/:id")
  @RequireAdminPermission("mining.edit")
  @ApiOkResponse({ schema: adminResponseSchemas.updateMiningPlan })
  @ApiConflictResponse({ description: "Original request differs or plan review no longer qualifies. CONFIGURATION_CHANGED with auditId is a durable rejection.", schema: { type:"object",properties:{ code:{type:"string"},message:{type:"string"},auditId:{type:"string"} } } })
  updateMiningPlan(
    @Req() request: AuthenticatedRequest,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() body: UpdateMiningPlanDto,
  ) {
    const { reason, idempotencyKey, expectedPlan, ...patch } = body;
    return this.adminService.updateMiningPlan(id, patch, {
      adminId: request.user.userId,
      reason,
      idempotencyKey,
      expectedPlan,
    });
  }

  // --- Loan Plans ---
  @Get("loan-plans")
  @RequireAdminPermission("loans.view")
  @ApiOkResponse({ schema: { type: "array", items: loanPlanResponseSchema } })
  getLoanPlans() {
    return this.adminService.getLoanPlans();
  }

  @Get("loan-assets")
  @RequireAdminPermission("loans.view")
  @ApiOkResponse({ schema: adminResponseSchemas.getLoanAssets })
  getLoanAssets() {
    return this.adminService.getLoanAssets();
  }

  @Post("loan-plans")
  @RequireAdminPermission("loans.edit")
  @ApiCreatedResponse({ schema: adminResponseSchemas.createLoanPlan })
  @ApiConflictResponse({ description: "Original request differs or plan review no longer qualifies. CONFIGURATION_CHANGED with auditId is a durable rejection.", schema: { type:"object",properties:{ code:{type:"string"},message:{type:"string"},auditId:{type:"string"} } } })
  createLoanPlan(
    @Req() request: AuthenticatedRequest,
    @Body() body: CreateLoanPlanDto,
  ) {
    const { reason, idempotencyKey, ...plan } = body;
    return this.adminService.createLoanPlan(plan, {
      adminId: request.user.userId,
      reason,
      idempotencyKey,
    });
  }

  @Patch("loan-plans/:id")
  @RequireAdminPermission("loans.edit")
  @ApiOkResponse({ schema: adminResponseSchemas.updateLoanPlan })
  @ApiConflictResponse({ description: "Original request differs or plan review no longer qualifies. CONFIGURATION_CHANGED with auditId is a durable rejection.", schema: { type:"object",properties:{ code:{type:"string"},message:{type:"string"},auditId:{type:"string"} } } })
  updateLoanPlan(
    @Req() request: AuthenticatedRequest,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() body: UpdateLoanPlanDto,
  ) {
    const { reason, idempotencyKey, expectedPlan, ...patch } = body;
    return this.adminService.updateLoanPlan(id, patch, {
      adminId: request.user.userId,
      reason,
      idempotencyKey,
      expectedPlan,
    });
  }

  @Get("mining/subscriptions")
  @RequireAdminPermission("mining.view")
  @ApiQuery({ name: "userId", required: false, type: String, description: "Return only this customer's subscriptions when supplied." })
  @ApiOkResponse({ schema: { type: "array", items: miningSubscriptionResponseSchema } })
  getMiningSubscriptions(@Query("userId", new ParseUUIDPipe({ optional: true })) userId?: string) {
    return userId
      ? this.miningService.getUserSubscriptions(userId)
      : this.miningService.getAllSubscriptions();
  }

  @Get("loans/applications")
  @RequireAdminPermission("loans.view")
  @ApiOkResponse({ schema: { type: "array", items: loanApplicationResponseSchema } })
  getLoanApplications() {
    return this.loanService.getAllLoans();
  }

  @Post("loans/applications/:id/approve")
  @RequireAdminPermission("loans.edit")
  @ApiCreatedResponse({ schema: { ...loanApplicationResponseSchema, properties: { ...loanApplicationResponseSchema.properties, auditId: { type: "string", nullable: true }, replayed: { type: "boolean" } } } })
  approveLoanApplication(
    @Req() request: AuthenticatedRequest,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() body: LoanAdminDecisionDto,
  ) {
    return this.loanService.approveLoan(id, body.idempotencyKey, {
      adminId: request.user.userId,
      reason: body.reason,
    });
  }

  @Post("loans/applications/:id/reject")
  @RequireAdminPermission("loans.edit")
  @ApiCreatedResponse({ schema: { ...loanApplicationResponseSchema, properties: { ...loanApplicationResponseSchema.properties, auditId: { type: "string", nullable: true }, replayed: { type: "boolean" } } } })
  rejectLoanApplication(
    @Req() request: AuthenticatedRequest,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() body: LoanAdminDecisionDto,
  ) {
    return this.loanService.rejectLoan(id, body.idempotencyKey, {
      adminId: request.user.userId,
      reason: body.reason,
    });
  }

  @Get("risk/pairs")
  @RequireAdminPermission("binary.view")
  @ApiOkResponse({ schema: adminResponseSchemas.getBinaryPairs })
  getBinaryPairs() {
    return this.adminService.getBinaryPairs();
  }

  @Get("binary/global-config")
  @ApiOkResponse({ description: "Current global policy or unpersisted blank draft.", schema: binaryGlobalConfigurationSchema })
  @RequireAdminPermission("binary.view")
  getBinaryGlobalConfiguration() {
    return this.adminService.getBinaryGlobalConfiguration();
  }

  @Post("binary/global-config")
  @ApiCreatedResponse({ description: "Saved global policy or original replay receipt.", schema: binaryGlobalConfigurationUpdateSchema })
  @ApiConflictResponse({
    description: "The reviewed global Binary configuration version is stale.",
    schema: {
      type: "object",
      required: ["statusCode", "code", "message"],
      properties: {
        statusCode: { type: "integer", enum: [409] },
        code: { type: "string", enum: ["BINARY_GLOBAL_CONFIGURATION_STALE"] },
        message: { type: "string" },
      },
    },
  })
  @RequireAdminPermission("binary.edit")
  updateBinaryGlobalConfiguration(
    @Body() body: UpdateBinaryGlobalConfigurationDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.adminService.updateBinaryGlobalConfiguration(
      body,
      request.user.userId,
    );
  }

  @Get("binary/config")
  @ApiOkResponse({ description: "Latest configuration rows, optionally filtered by pair.", schema: binaryConfigurationListSchema })
  @ApiQuery({ name: "pair", required: false, type: String })
  @RequireAdminPermission("binary.view")
  getBinaryConfiguration(@Query("pair") pair?: string) {
    return this.adminService.getBinaryConfigurations(pair);
  }

  @Post("binary/config")
  @ApiCreatedResponse({ description: "Saved configuration row or original replay receipt.", schema: binaryConfigurationUpdateSchema })
  @RequireAdminPermission("binary.edit")
  updateBinaryConfiguration(
    @Body() body: UpdateBinaryConfigurationDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.adminService.updateBinaryConfiguration(
      body,
      request.user.userId,
    );
  }
}
