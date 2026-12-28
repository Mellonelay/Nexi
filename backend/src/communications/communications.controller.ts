import { communicationsResponseSchemas } from "./communications-response.schemas";
import {
  Body,
  Controller,
  GoneException,
  Get,
  Header,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
  StreamableFile,
  UseGuards,
  UseInterceptors,
  UploadedFile,
} from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import {
  ApiBody,
  ApiBearerAuth,
  ApiBadRequestResponse,
  ApiConsumes,
  ApiCreatedResponse,
  ApiConflictResponse,
  ApiForbiddenResponse,
  ApiOkResponse,
  ApiNotFoundResponse,
  ApiOperation,
  ApiProduces,
  ApiQuery,
  ApiResponse,
  ApiUnauthorizedResponse,
  ApiTags,
} from "@nestjs/swagger";
import { Role } from "../prisma/sqlite-client";
import type { AuthenticatedRequest } from "../auth/auth.types";
import { AuthSurfaceGuard } from "../auth/auth-surface.guard";
import { RequireAuthSurface } from "../auth/auth-surface.decorator";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { Roles } from "../auth/roles.decorator";
import { RolesGuard } from "../auth/roles.guard";
import { AuthRateLimit } from "../auth/auth-rate-limit.decorator";
import { AuthRateLimitGuard } from "../auth/auth-rate-limit.guard";
import { AdminPermissionGuard } from "../admin/admin-permission.guard";
import { RequireAdminPermission } from "../admin/admin-permission.decorator";
import { CommunicationsService } from "./communications.service";
import { AdminOperatorAlertsService } from "./admin-operator-alerts.service";
import { SUPPORT_ATTACHMENT_MAX_BYTES, type SupportUpload } from "./support-attachment-storage.service";
import {
  AnnouncementPublishDto,
  LearnPublishDto,
  CreateAnnouncementDto,
  CreateLearnCategoryDto,
  CreateLearnContentDto,
  ContentLocaleQueryDto,
  PageQueryDto,
  ReportConversationDto,
  ResolveMessageModerationDto,
  SendSupportMessageDto,
  AdminMessageResponseDto,
  AdminMessageModerationCaseResponseDto,
  MessageModerationMutationResponseDto,
  MessageReadResponseDto,
  SupportAttachmentResponseDto,
  SupportMessageResponseDto,
  SupportThreadResponseDto,
  UpdateAnnouncementDto,
  UpdateLearnCategoryStatusDto,
  UpdateLearnContentDto,
  SendNotificationDto,
} from "./communications.dto";

const operatorAlertPreferencesSchema = {"type": "object","required": ["categories","disabledCategories"],"properties": {"categories": {"type": "array","items": {"type": "string","enum": ["ACCOUNT","IDENTITY","WALLET","TRADING","PRODUCT","SYSTEM"]}},"disabledCategories": {"type": "array","items": {"type": "string","enum": ["ACCOUNT","IDENTITY","WALLET","TRADING","PRODUCT","SYSTEM"]}}}};








@ApiTags("Communications")
@Controller("communications")
export class CommunicationsController {
  constructor(
    private readonly service: CommunicationsService,
    private readonly operatorAlerts: AdminOperatorAlertsService,
  ) {}
  @Get("support/thread")
  @ApiBearerAuth()
  @ApiUnauthorizedResponse({ description: "A valid Public user session is required." })
  @ApiForbiddenResponse({ description: "The support conversation is restricted." })
  @ApiQuery({ name: "page", required: false, type: Number, minimum: 1 })
  @ApiQuery({ name: "limit", required: false, type: Number, minimum: 1, maximum: 100 })
  @ApiOkResponse({ type: SupportThreadResponseDto, description: "The customer's canonical NEXI support thread; messages is empty when none exist." })
  @UseGuards(JwtAuthGuard, AuthSurfaceGuard, RolesGuard)
  @RequireAuthSurface("PUBLIC")
  @Roles(Role.USER)
  supportThread(@Req() req: AuthenticatedRequest, @Query() q: PageQueryDto) {
    return this.service.supportThread(req.user.userId, q.page, q.limit);
  }
  @Get("support/messages/by-intent")
  @ApiBearerAuth()
  @ApiQuery({ name: "idempotencyKey", required: true, type: String, description: "Exact original support message request key, scoped to the authenticated customer." })
  @ApiOkResponse({ description: "Original owned support message when persisted; HTTP 200 has an empty body when the original message is not yet persisted.", type: SupportMessageResponseDto })
  @UseGuards(JwtAuthGuard, AuthSurfaceGuard, RolesGuard)
  @RequireAuthSurface("PUBLIC")
  @Roles(Role.USER)
  supportMessageByIntent(@Req() req: AuthenticatedRequest, @Query("idempotencyKey") idempotencyKey: string) {
    return this.service.getSupportMessageByIntent(req.user.userId, idempotencyKey);
  }
  @Post("support/messages")
  @ApiBearerAuth()
  @ApiBadRequestResponse({ description: "Message text or at least one valid attachment is required." })
  @ApiUnauthorizedResponse({ description: "A valid Public user session is required." })
  @ApiForbiddenResponse({ description: "The support conversation is restricted." })
  @ApiResponse({ status: 409, description: "The idempotency key was already used with a different message payload." })
  @ApiCreatedResponse({ type: SupportMessageResponseDto, description: "The persisted message in the canonical support conversation." })
  @UseGuards(JwtAuthGuard, AuthSurfaceGuard, RolesGuard)
  @RequireAuthSurface("PUBLIC")
  @Roles(Role.USER)
  supportMessage(@Req() req: AuthenticatedRequest, @Body() dto: SendSupportMessageDto) {
    return this.service.sendSupportMessage(req.user.userId, dto.body ?? "", dto.idempotencyKey, dto.attachmentIds);
  }
  @Post("support/attachments")
  @ApiBearerAuth()
  @ApiBadRequestResponse({ description: "File is missing, oversized, or not an allowed content type." })
  @ApiUnauthorizedResponse({ description: "A valid Public user session is required." })
  @ApiConsumes("multipart/form-data")
  @ApiBody({ schema: { type: "object", required: ["file"], properties: { file: { type: "string", format: "binary" } } } })
  @ApiCreatedResponse({ type: SupportAttachmentResponseDto, description: "Private staged attachment reference for a later support message." })
  @UseGuards(JwtAuthGuard, AuthSurfaceGuard, RolesGuard, AuthRateLimitGuard)
  @RequireAuthSurface("PUBLIC")
  @AuthRateLimit("message-attachment")
  @Roles(Role.USER)
  @UseInterceptors(FileInterceptor("file", { limits: { fileSize: SUPPORT_ATTACHMENT_MAX_BYTES, files: 1 } }))
  uploadSupportAttachment(@Req() req: AuthenticatedRequest, @UploadedFile() file?: SupportUpload) {
    return this.service.uploadSupportAttachment(req.user.userId, file);
  }
  @Get("support/attachments/:id")
  @ApiBearerAuth()
  @ApiUnauthorizedResponse({ description: "A valid Public user session is required." })
  @ApiForbiddenResponse({ description: "The attachment is not linked to this user's support conversation." })
  @ApiResponse({ status: 404, description: "The attachment does not exist or is unavailable to this user." })
  @ApiProduces("image/png", "image/jpeg", "image/webp", "application/pdf")
  @ApiOkResponse({ schema: { type: "string", format: "binary" }, description: "Private attachment; access is restricted to its conversation participant." })
  @UseGuards(JwtAuthGuard, AuthSurfaceGuard, RolesGuard)
  @RequireAuthSurface("PUBLIC")
  @Roles(Role.USER)
  @Header("X-Content-Type-Options", "nosniff")
  @Header("Cache-Control", "private, no-store")
  async getSupportAttachment(@Req() req: AuthenticatedRequest, @Param("id", ParseUUIDPipe) id: string) {
    const { attachment, body } = await this.service.getSupportAttachment(req.user.userId, id);
    return new StreamableFile(body, {
      type: attachment.mimeType,
      disposition: `attachment; filename*=UTF-8''${encodeURIComponent(attachment.name)}`,
      length: attachment.size,
    });
  }
  @Post("messages")
  @ApiBearerAuth()
  @ApiOperation({ deprecated: true, description: "Recipient-selected Public messaging is retired. Use the NEXI support conversation." })
  @ApiResponse({ status: 410, description: "Recipient-selected messaging has been retired." })
  @UseGuards(JwtAuthGuard, AuthSurfaceGuard, RolesGuard)
  @RequireAuthSurface("PUBLIC")
  @Roles(Role.USER)
  message() {
    throw new GoneException("Recipient-selected messaging is retired. Use the NEXI support conversation.");
  }
  @ApiBearerAuth()
  @Post("messages/:id/read")
  @ApiCreatedResponse({ type: MessageReadResponseDto, description: "The persisted message with its canonical read timestamp." })
  @ApiNotFoundResponse({ description: "Message not found or unavailable to this recipient." })
  @UseGuards(JwtAuthGuard, AuthSurfaceGuard)
  @RequireAuthSurface("PUBLIC")
  readMessage(
    @Req() req: AuthenticatedRequest,
    @Param("id") id: string,
  ) {
    return this.service.markMessageRead(req.user.userId, id);
  }
  @ApiBearerAuth()
  @Get("messages")
  @UseGuards(JwtAuthGuard, AuthSurfaceGuard)
  @RequireAuthSurface("PUBLIC")
  @ApiOkResponse({ schema: communicationsResponseSchemas.messages })
  messages(
    @Req() req: AuthenticatedRequest,
    @Query() q: PageQueryDto,
  ) {
    return this.service.listMessages(req.user.userId, q.page, q.limit);
  }
  @ApiBearerAuth()
  @Get("conversations")
  @UseGuards(JwtAuthGuard, AuthSurfaceGuard)
  @RequireAuthSurface("PUBLIC")
  @ApiOkResponse({ schema: communicationsResponseSchemas.conversations })
  conversations(
    @Req() req: AuthenticatedRequest,
    @Query() q: PageQueryDto,
  ) {
    return this.service.listConversations(req.user.userId, q.page, q.limit);
  }
  @ApiBearerAuth()
  @Post("conversations/:id/report")
  @ApiCreatedResponse({
    description: "Persisted moderation case for an owned conversation; not a conversation restriction or resolution.",
    schema: {
      type: "object",
      required: ["id", "conversationId", "messageId", "reporterId", "reportedUserId", "reason", "status", "resolution", "reviewedById", "createdAt", "updatedAt"],
      properties: {
        id: { type: "string" }, conversationId: { type: "string" },
        messageId: { type: "string", nullable: true }, reporterId: { type: "string" },
        reportedUserId: { type: "string", nullable: true }, reason: { type: "string" },
        status: { type: "string" }, resolution: { type: "string", nullable: true },
        reviewedById: { type: "string", nullable: true },
        createdAt: { type: "string", format: "date-time" },
        updatedAt: { type: "string", format: "date-time" },
      },
    },
  })
  @UseGuards(JwtAuthGuard, AuthSurfaceGuard)
  @RequireAuthSurface("PUBLIC")
  reportConversation(
    @Req() req: AuthenticatedRequest,
    @Param("id") id: string,
    @Body() dto: ReportConversationDto,
  ) {
    return this.service.reportConversation(
      req.user.userId,
      id,
      dto.reason,
      dto.messageId,
    );
  }
  @ApiBearerAuth()
  @Get("notifications")
  @UseGuards(JwtAuthGuard, AuthSurfaceGuard)
  @RequireAuthSurface("PUBLIC")
  @ApiOkResponse({ schema: communicationsResponseSchemas.notifications })
  notifications(
    @Req() req: AuthenticatedRequest,
    @Query() q: PageQueryDto,
  ) {
    return this.service.listNotifications(req.user.userId, q.page, q.limit);
  }
  @ApiBearerAuth()
  @Get("notifications/unread-count")
  @ApiOkResponse({ schema: { type: "object", required: ["count"], properties: { count: { type: "integer", minimum: 0 } } } })
  @UseGuards(JwtAuthGuard, AuthSurfaceGuard)
  @RequireAuthSurface("PUBLIC")
  unreadNotificationCount(@Req() req: AuthenticatedRequest) {
    return this.service.unreadNotificationCount(req.user.userId);
  }
  @ApiBearerAuth()
  @Patch("notifications/read-all")
  @UseGuards(JwtAuthGuard, AuthSurfaceGuard)
  @RequireAuthSurface("PUBLIC")
  @ApiOkResponse({ schema: { type: "object", required: ["ok", "markedCount"], properties: { ok: { type: "boolean", enum: [true] }, markedCount: { type: "integer", minimum: 0 } } } })
  markAllNotificationsRead(@Req() req: AuthenticatedRequest) {
    return this.service.markAllNotificationsRead(req.user.userId);
  }
  @ApiBearerAuth()
  @Post("notifications/:id/read")
  @UseGuards(JwtAuthGuard, AuthSurfaceGuard)
  @RequireAuthSurface("PUBLIC")
  @ApiCreatedResponse({ description: "Persisted notification when present; an absent readback returns an empty HTTP 200 body.", schema: communicationsResponseSchemas.read })
  read(
    @Req() req: AuthenticatedRequest,
    @Param("id") id: string,
  ) {
    return this.service.markNotificationRead(req.user.userId, id);
  }
  @Get("announcements")
  @ApiOkResponse({ schema: communicationsResponseSchemas.announcements })
  announcements(@Query() q: ContentLocaleQueryDto) {
    return this.service.announcements(q.locale);
  }
  @Get("learn")
  @ApiOkResponse({ schema: communicationsResponseSchemas.learn })
  learn(@Query() q: ContentLocaleQueryDto) {
    return this.service.learn(q.locale);
  }
  @Get("learn/categories")
  @ApiOkResponse({ schema: communicationsResponseSchemas.learnCategories })
  learnCategories() {
    return this.service.listLearnCategories();
  }
  @Get("learn/:slug")
  @ApiOkResponse({ schema: communicationsResponseSchemas.learnDetail })
  learnDetail(
    @Param("slug") slug: string,
    @Query() q: ContentLocaleQueryDto,
  ) {
    return this.service.learnDetail(slug, q.locale);
  }
  @ApiBearerAuth()
  @Post("admin/announcements")
  @UseGuards(JwtAuthGuard, AuthSurfaceGuard, RolesGuard, AdminPermissionGuard)
  @RequireAuthSurface("ADMIN")
  @Roles(Role.ADMIN)
  @RequireAdminPermission("announcements.publish")
  @ApiCreatedResponse({ schema: communicationsResponseSchemas.createAnnouncement })
  createAnnouncement(@Body() dto: CreateAnnouncementDto, @Req() req: AuthenticatedRequest) {
    return this.service.createAnnouncement(dto, req.user.userId);
  }
  @ApiBearerAuth()
  @Patch("admin/announcements/:id")
  @UseGuards(JwtAuthGuard, AuthSurfaceGuard, RolesGuard, AdminPermissionGuard)
  @RequireAuthSurface("ADMIN")
  @Roles(Role.ADMIN)
  @RequireAdminPermission("announcements.publish")
  @ApiOkResponse({ schema: communicationsResponseSchemas.updateAnnouncement })
  updateAnnouncement(@Param("id") id: string, @Body() dto: UpdateAnnouncementDto, @Req() req: AuthenticatedRequest) {
    return this.service.updateAnnouncement(id, dto, req.user.userId);
  }
  @ApiBearerAuth()
  @Post("admin/announcements/:id/publish")
  @UseGuards(JwtAuthGuard, AuthSurfaceGuard, RolesGuard, AdminPermissionGuard)
  @RequireAuthSurface("ADMIN")
  @Roles(Role.ADMIN)
  @RequireAdminPermission("announcements.publish")
  @ApiCreatedResponse({ schema: communicationsResponseSchemas.publishAnnouncement })
  publishAnnouncement(@Param("id") id: string, @Body() dto: AnnouncementPublishDto, @Req() req: AuthenticatedRequest) {
    return this.service.publishAnnouncement(id, dto.idempotencyKey, dto.reason, req.user.userId, dto.expectedConfiguration);
  }
  @Get("admin/messages")
  @ApiBearerAuth()
  @ApiQuery({ name: "page", required: false, type: 'integer', minimum: 1 })
  @ApiQuery({ name: "limit", required: false, type: 'integer', minimum: 1, maximum: 100 })
  @ApiOkResponse({ type: AdminMessageResponseDto, isArray: true, description: "Operator message records with canonical support-customer linkage." })
  @UseGuards(JwtAuthGuard, AuthSurfaceGuard, RolesGuard, AdminPermissionGuard)
  @RequireAuthSurface("ADMIN")
  @Roles(Role.ADMIN)
  @RequireAdminPermission("messages.view")
  adminMessages(@Query() q: PageQueryDto) {
    return this.service.adminMessages(q.page, q.limit);
  }
  @ApiBearerAuth()
  @Post("admin/messages/:id/read")
  @ApiCreatedResponse({ type: MessageReadResponseDto, description: "The persisted message with its canonical read timestamp." })
  @ApiNotFoundResponse({ description: "Message not found or unavailable to this administrator." })
  @UseGuards(JwtAuthGuard, AuthSurfaceGuard, RolesGuard, AdminPermissionGuard)
  @RequireAuthSurface("ADMIN")
  @Roles(Role.ADMIN)
  @RequireAdminPermission("messages.view")
  markAdminMessageRead(@Req() req: AuthenticatedRequest, @Param("id") id: string) {
    return this.service.markAdminMessageRead(req.user.userId, id);
  }
  @Get("admin/messages/moderation")
  @UseGuards(JwtAuthGuard, AuthSurfaceGuard, RolesGuard, AdminPermissionGuard)
  @RequireAuthSurface("ADMIN")
  @Roles(Role.ADMIN)
  @RequireAdminPermission("messages.view")
  @ApiBearerAuth()
  @ApiOkResponse({ type: [AdminMessageModerationCaseResponseDto] })
  @ApiUnauthorizedResponse()
  @ApiForbiddenResponse()
  adminMessageModeration(@Query() q: PageQueryDto) {
    return this.service.adminMessageModeration(q.page, q.limit);
  }
  @Patch("admin/messages/moderation/:id")
  @UseGuards(JwtAuthGuard, AuthSurfaceGuard, RolesGuard, AdminPermissionGuard)
  @RequireAuthSurface("ADMIN")
  @Roles(Role.ADMIN)
  @RequireAdminPermission("messages.send")
  @ApiBearerAuth()
  @ApiOkResponse({ type: MessageModerationMutationResponseDto })
  @ApiConflictResponse({ description: "Original moderation request or audit does not match." })
  @ApiUnauthorizedResponse()
  @ApiForbiddenResponse()
  @ApiNotFoundResponse({ description: "Moderation case not found" })
  resolveMessageModeration(
    @Req() req: AuthenticatedRequest,
    @Param("id") id: string,
    @Body() dto: ResolveMessageModerationDto,
  ) {
    return this.service.resolveMessageModeration(id, req.user.userId, dto);
  }
  @ApiBearerAuth()
  @Get("admin/notifications")
  @UseGuards(JwtAuthGuard, AuthSurfaceGuard, RolesGuard, AdminPermissionGuard)
  @RequireAuthSurface("ADMIN")
  @Roles(Role.ADMIN)
  @RequireAdminPermission("notifications.view")
  @ApiOkResponse({ schema: communicationsResponseSchemas.adminNotifications })
  adminNotifications(@Query() q: PageQueryDto) { return this.service.adminNotifications(q.page, q.limit); }
  @ApiBearerAuth()
  @Post("admin/notifications")
  @UseGuards(JwtAuthGuard, AuthSurfaceGuard, RolesGuard, AdminPermissionGuard)
  @RequireAuthSurface("ADMIN")
  @Roles(Role.ADMIN)
  @RequireAdminPermission("notifications.send")
  @ApiCreatedResponse({ schema: communicationsResponseSchemas.sendAdminNotification })
  @ApiConflictResponse({description:"Original request conflicts or recipient does not exist; NOTIFICATION_RECIPIENT_UNAVAILABLE with auditId is a durable rejection.",
    schema:{type:"object",properties:{code:{type:"string"},message:{type:"string"},auditId:{type:"string"}}}})
  sendAdminNotification(@Body() dto: SendNotificationDto, @Req() req: AuthenticatedRequest) {
    return this.service.sendAdminNotification(dto, req.user.userId);
  }
  @ApiBearerAuth()
  @Get("admin/operator-alerts")
  @UseGuards(JwtAuthGuard, AuthSurfaceGuard, RolesGuard, AdminPermissionGuard)
  @RequireAuthSurface("ADMIN")
  @Roles(Role.ADMIN)
  @RequireAdminPermission("operator_alerts.view")
  @ApiOkResponse({ schema: {
    ...operatorAlertPreferencesSchema,
    required: [...operatorAlertPreferencesSchema.required, "items", "unreadCount", "snapshotAt"],
    properties: { ...operatorAlertPreferencesSchema.properties,
      items: {"type": "array","items": {"type": "object","required": ["id","sourceEventId","category","severity","title","summary","referenceType","referenceId","createdAt","materializedAt","readAt","href"],"properties": {"id": {"type": "string"},"sourceEventId": {"type": "string"},"category": {"type": "string","enum": ["ACCOUNT","IDENTITY","WALLET","TRADING","PRODUCT","SYSTEM"]},"severity": {"type": "string"},"title": {"type": "string"},"summary": {"type": "string"},"referenceType": {"type": "string"},"referenceId": {"type": "string"},"createdAt": {"type": "string","format": "date-time"},"materializedAt": {"type": "string","format": "date-time","nullable": true},"readAt": {"type": "string","format": "date-time","nullable": true},"href": {"type": "string"}}}},
      unreadCount: { type: "integer" },
      snapshotAt: { type: "string", format: "date-time" },
    },
  } })
  operatorAlertsList(@Req() req: AuthenticatedRequest) {
    return this.operatorAlerts.list(req.user.userId);
  }

  @Get("admin/operator-alerts/preferences")
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, AuthSurfaceGuard, RolesGuard, AdminPermissionGuard)
  @RequireAuthSurface("ADMIN")
  @Roles(Role.ADMIN)
  @RequireAdminPermission("operator_alerts.view")
  @ApiOkResponse({ schema: operatorAlertPreferencesSchema })
  operatorAlertPreferences(@Req() req: AuthenticatedRequest) {
    return this.operatorAlerts.preferences(req.user.userId);
  }

  @Patch("admin/operator-alerts/preferences")
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, AuthSurfaceGuard, RolesGuard, AdminPermissionGuard)
  @RequireAuthSurface("ADMIN")
  @Roles(Role.ADMIN)
  @RequireAdminPermission("operator_alerts.view")
  @ApiOkResponse({ schema: operatorAlertPreferencesSchema })
  updateOperatorAlertPreferences(@Req() req: AuthenticatedRequest, @Body() body: { disabledCategories: unknown }) {
    return this.operatorAlerts.updatePreferences(req.user.userId, body.disabledCategories);
  }

  @Patch("admin/operator-alerts/read-all")
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, AuthSurfaceGuard, RolesGuard, AdminPermissionGuard)
  @RequireAuthSurface("ADMIN")
  @Roles(Role.ADMIN)
  @RequireAdminPermission("operator_alerts.view")
  @ApiOkResponse({ schema: { type: "object", required: ["ok", "markedCount"], properties: { ok: { type: "boolean" }, markedCount: { type: "integer" } } } })
  markAllOperatorAlertsRead(@Req() req: AuthenticatedRequest) {
    return this.operatorAlerts.markAllRead(req.user.userId);
  }

  @Patch("admin/operator-alerts/:id/read")
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, AuthSurfaceGuard, RolesGuard, AdminPermissionGuard)
  @RequireAuthSurface("ADMIN")
  @Roles(Role.ADMIN)
  @RequireAdminPermission("operator_alerts.view")
  @ApiOkResponse({ schema: {"type": "object","required": ["ok"],"properties": {"ok": {"type": "boolean"}}} })
  markOperatorAlertRead(@Req() req: AuthenticatedRequest, @Param("id") id: string) {
    return this.operatorAlerts.markRead(req.user.userId, id);
  }

  @ApiBearerAuth()
  @Get("admin/learn/articles")
  @UseGuards(JwtAuthGuard, AuthSurfaceGuard, RolesGuard, AdminPermissionGuard)
  @RequireAuthSurface("ADMIN")
  @Roles(Role.ADMIN)
  @RequireAdminPermission("learn.view")
  @ApiOkResponse({ schema: communicationsResponseSchemas.adminLearnArticles })
  adminLearnArticles() {
    return this.service.adminLearnArticles();
  }
  @ApiBearerAuth()
  @Get("admin/learn/categories")
  @UseGuards(JwtAuthGuard, AuthSurfaceGuard, RolesGuard, AdminPermissionGuard)
  @RequireAuthSurface("ADMIN")
  @Roles(Role.ADMIN)
  @RequireAdminPermission("learn.view")
  @ApiOkResponse({ schema: communicationsResponseSchemas.adminLearnCategories })
  adminLearnCategories() {
    return this.service.adminLearnCategories();
  }
  @ApiBearerAuth()
  @Post("admin/learn/categories")
  @UseGuards(JwtAuthGuard, AuthSurfaceGuard, RolesGuard, AdminPermissionGuard)
  @RequireAuthSurface("ADMIN")
  @Roles(Role.ADMIN)
  @RequireAdminPermission("learn.publish")
  @ApiCreatedResponse({ schema: communicationsResponseSchemas.createLearnCategory })
  createLearnCategory(@Req() req: AuthenticatedRequest, @Body() dto: CreateLearnCategoryDto) {
    return this.service.createLearnCategory(req.user.userId, dto);
  }
  @ApiBearerAuth()
  @Patch("admin/learn/categories/:id")
  @UseGuards(JwtAuthGuard, AuthSurfaceGuard, RolesGuard, AdminPermissionGuard)
  @RequireAuthSurface("ADMIN")
  @Roles(Role.ADMIN)
  @RequireAdminPermission("learn.publish")
  @ApiOkResponse({ schema: communicationsResponseSchemas.updateLearnCategoryStatus })
  updateLearnCategoryStatus(
    @Req() req: AuthenticatedRequest,
    @Param("id") id: string,
    @Body() dto: UpdateLearnCategoryStatusDto,
  ) {
    return this.service.updateLearnCategoryStatus(id, req.user.userId, dto);
  }
  @ApiBearerAuth()
  @Post("admin/learn")
  @UseGuards(JwtAuthGuard, AuthSurfaceGuard, RolesGuard, AdminPermissionGuard)
  @RequireAuthSurface("ADMIN")
  @Roles(Role.ADMIN)
  @RequireAdminPermission("learn.publish")
  @ApiCreatedResponse({ schema: communicationsResponseSchemas.createLearn })
  createLearn(@Body() dto: CreateLearnContentDto, @Req() req?: AuthenticatedRequest) {
    return req?.user?.userId ? this.service.createLearn(dto, req.user.userId) : this.service.createLearn(dto);
  }
  @ApiBearerAuth()
  @Patch("admin/learn/:id")
  @UseGuards(JwtAuthGuard, AuthSurfaceGuard, RolesGuard, AdminPermissionGuard)
  @RequireAuthSurface("ADMIN")
  @Roles(Role.ADMIN)
  @RequireAdminPermission("learn.publish")
  @ApiOkResponse({ schema: communicationsResponseSchemas.updateLearn })
  updateLearn(@Param("id") id: string, @Body() dto: UpdateLearnContentDto, @Req() req?: AuthenticatedRequest) {
    return req?.user?.userId ? this.service.updateLearn(id, dto, req.user.userId) : this.service.updateLearn(id, dto);
  }
  @ApiBearerAuth()
  @Post("admin/learn/:id/publish")
  @UseGuards(JwtAuthGuard, AuthSurfaceGuard, RolesGuard, AdminPermissionGuard)
  @RequireAuthSurface("ADMIN")
  @Roles(Role.ADMIN)
  @RequireAdminPermission("learn.publish")
  @ApiCreatedResponse({ schema: communicationsResponseSchemas.publishLearn })
  publishLearn(@Param("id") id: string, @Body() dto: LearnPublishDto, @Req() req?: AuthenticatedRequest) {
    return req?.user?.userId
      ? this.service.publishLearn(id, dto.idempotencyKey, req.user.userId, dto.reason, dto.expectedRevision)
      : this.service.publishLearn(id, dto.idempotencyKey);
  }
}
