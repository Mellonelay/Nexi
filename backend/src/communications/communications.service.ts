import { announcementPersistenceValues, contentInstantSql, learnCategoryReviewSql } from "./content-review";
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  Optional,
  ServiceUnavailableException,
} from "@nestjs/common";
import { Role, Prisma } from "../prisma/sqlite-client";
import { createHash, randomUUID } from "crypto";
import { SqlitePrismaService } from "../sqlite/sqlite-prisma.service";
import { RedisService } from "../redis/redis.service";
import { EventOutboxService } from "../events/event-outbox.service";
import { SqliteCommunicationsCommandGateway } from "../sqlite/sqlite-communications-command.gateway";
import type { SqliteBridgeBatchStatement } from "../sqlite/sqlite-bridge.service";
import { SUPPORT_ATTACHMENT_MAX_COUNT, SupportAttachmentStorageService, type SupportAttachment, type SupportUpload } from "./support-attachment-storage.service";

export const NEXI_SUPPORT_CHANNEL_ID = "support:nexi";

type ResolveMessageModerationInput = {
  reason?: string;
  status: "OPEN" | "RESOLVED";
  resolution?: string;
  conversationState?: "ACTIVE" | "RESTRICTED";
  idempotencyKey: string;
};

type LearnArticleUpdateData = {
  reason?: string;
  idempotencyKey?: string;
  title?: string;
  body?: string;
  summary?: string | null;
  localizations?: unknown;
  status?: string;
  expectedRevision?: number;
  attachments?: unknown;
  categoryId?: string | null;
  scheduledAt?: string | null;
  tags?: string[];
  media?: Array<{ url: string; altText?: string; provider?: string; metadata?: unknown }>;
};

type LearnArticleCreateData = Omit<
  LearnArticleUpdateData,
  "title" | "body"
> & {
  slug: string;
  title: string;
  body: string;
};

type LearnArticleUpdateContext = {
  id: string;
  data: LearnArticleUpdateData;
  next: any;
  now: string;
};

function parseSupportAttachments(value: unknown): SupportAttachment[] {
  if (typeof value === "string") {
    try { value = JSON.parse(value); } catch { return []; }
  }
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is SupportAttachment =>
    !!item && typeof item === "object" &&
    typeof item.id === "string" && typeof item.name === "string" &&
    typeof item.mimeType === "string" && Number.isSafeInteger(item.size) && item.size >= 0,
  );
}

@Injectable()
export class CommunicationsService {
  constructor(
    private readonly d1: SqlitePrismaService,
    private readonly outbox: EventOutboxService,
    private readonly sqliteCommunications: SqliteCommunicationsCommandGateway,
    private readonly redis: RedisService,
    @Optional() private readonly supportAttachments?: SupportAttachmentStorageService,
  ) {}

  private get attachmentStorage(): SupportAttachmentStorageService {
    if (!this.supportAttachments) throw new ServiceUnavailableException("Support attachment storage provider is unavailable");
    return this.supportAttachments;
  }

  private get database(): any {
    return this.d1;
  }

  private id(prefix: string, key: string): string {
    const h = createHash("sha256")
      .update(`${prefix}:${key}`)
      .digest("hex")
      .slice(0, 32);
    return `${h.slice(0, 8)}-${h.slice(8, 12)}-5${h.slice(13, 16)}-${((parseInt(h.slice(16, 18), 16) & 0x3f) | 0x80).toString(16).padStart(2, "0")}${h.slice(18, 20)}-${h.slice(20)}`;
  }

  private async durableEvent(
    idempotencyKey: string,
    aggregateType: string,
    aggregateId: string,
    eventType: string,
    payload: Record<string, unknown>,
  ): Promise<void> {
    await this.outbox.recordEvent({
      idempotencyKey,
      aggregateType,
      aggregateId,
      eventType,
      correlationId: idempotencyKey,
      payload,
    });
  }

  async publishRealtimeEvent(
    type: string,
    referenceId: string,
    payload: Record<string, unknown>,
  ) {
    if (!this.redis.isAvailable()) return;
    try {
      await this.redis.publish(
        "nexi:b8:communications",
        JSON.stringify({
          type,
          referenceId,
          occurredAt: new Date().toISOString(),
          payload,
        }),
      );
    } catch {
      // This Pub/Sub invalidation is best effort. The durable EventOutbox and
      // REST readback, not Redis notification delivery, establish command truth.
    }
  }

  async createTicket(
    userId: string,
    subject: string,
    body: string,
    key: string,
  ) {
    const ticketId = this.id(`ticket:${userId}`, key);
    const createdAt = new Date().toISOString();
    const replyId = this.id(`reply:${ticketId}:${userId}`, key);
    await this.d1.atomicBatch([
      {
        sql: `INSERT INTO "SupportTicket" ("id", "userId", "subject", "status", "priority", "createdAt", "updatedAt") VALUES (?, ?, ?, 'OPEN', 'NORMAL', ?, ?) ON CONFLICT("id") DO NOTHING`,
        params: [ticketId, userId, subject, createdAt, createdAt],
      },
      {
        sql: `INSERT INTO "SupportTicketReply" ("id", "ticketId", "authorId", "body", "internal", "createdAt") VALUES (?, ?, ?, ?, 0, ?) ON CONFLICT("id") DO NOTHING`,
        params: [replyId, ticketId, userId, body, createdAt],
      },
    ]);
    const ticket = await this.database.supportTicket.findUnique({
      where: { id: ticketId },
      include: { replies: true },
    });
    if (!ticket) throw new BadRequestException("Support ticket was not materialized");
    await this.durableEvent(
      "support-ticket:" + ticket.id + ":" + key,
      "SUPPORT_TICKET",
      ticket.id,
      "SUPPORT_TICKET_OPENED",
      { userId },
    );
    await this.publishRealtimeEvent("SUPPORT_TICKET_OPENED", ticket.id, { userId });
    return ticket;
  }

  async listTickets(userId: string, page = 1, limit = 25) {
    const skip = (page - 1) * limit;
    return this.database.supportTicket.findMany({
      where: { userId },
      skip,
      take: limit,
      orderBy: [{ updatedAt: "desc" }, { id: "desc" }],
      include: {
        replies: {
          where: { internal: false },
          orderBy: { createdAt: "asc" },
        },
      },
    });
  }

  async reply(
    userId: string,
    ticketId: string,
    body: string,
    key: string,
    internal = false,
    attachments?: unknown,
    role?: Role,
  ) {
    const ticket = await this.database.supportTicket.findUnique({
      where: { id: ticketId },
    });
    if (!ticket) throw new NotFoundException("Support ticket not found");
    if (ticket.userId !== userId && role !== Role.ADMIN)
      throw new ForbiddenException("Ticket ownership required");
    const replyId = this.id(`reply:${ticketId}:${userId}`, key);
    const reply = await this.database.supportTicketReply.upsert({
      where: { id: replyId },
      update: {},
      create: {
        id: replyId,
        ticketId,
        authorId: userId,
        body,
        internal: role === Role.ADMIN ? internal : false,
        attachments: attachments as Prisma.InputJsonValue | undefined,
      },
    });
    await this.database.supportTicket.update({
      where: { id: ticketId },
      data: {
        updatedAt: new Date(),
        status: role === Role.ADMIN ? "PENDING_USER" : "OPEN",
      },
    });
    await this.durableEvent(
      "support-reply:" + replyId,
      "SUPPORT_TICKET",
      ticketId,
      "SUPPORT_TICKET_REPLIED",
      { replyId, userId },
    );
    await this.publishRealtimeEvent("SUPPORT_TICKET_REPLIED", ticketId, {
      replyId,
      userId: ticket.userId,
    });
    return reply;
  }

  async assign(ticketId: string, assignedToId: string) {
    const ticket = await this.database.supportTicket.findUnique({
      where: { id: ticketId },
    });
    if (!ticket) throw new NotFoundException("Support ticket not found");
    const updated = await this.database.supportTicket.update({
      where: { id: ticketId },
      data: { assignedToId, updatedAt: new Date() },
    });
    await this.durableEvent(
      "support-assign:" + ticketId + ":" + assignedToId,
      "SUPPORT_TICKET",
      ticketId,
      "SUPPORT_TICKET_ASSIGNED",
      { assignedToId },
    );
    await this.publishRealtimeEvent("SUPPORT_TICKET_ASSIGNED", ticketId, {
      userId: ticket.userId,
      assignedToId,
    });
    return updated;
  }

  private conversationIdentity(userA: string, userB: string) {
    const [participantAId, participantBId] = [userA, userB].sort();
    return {
      participantAId,
      participantBId,
      conversationId: `conversation:${participantAId}:${participantBId}`,
    };
  }

  private supportConversationIdentity(userId: string) {
    return this.conversationIdentity(userId, NEXI_SUPPORT_CHANNEL_ID);
  }

  private async supportConversation(userId: string, create: boolean) {
    const identity = this.supportConversationIdentity(userId);
    if (create) {
      if (this.sqliteCommunications.isEnabled()) await this.sqliteCommunications.ensureConversation({
        id: identity.conversationId,
        participantAId: identity.participantAId,
        participantBId: identity.participantBId,
      });
      else await this.database.messageConversation.upsert({
        where: { participantAId_participantBId: {
          participantAId: identity.participantAId,
          participantBId: identity.participantBId,
        } },
        update: {},
        create: identity,
      });
    }
    const conversation = await this.database.messageConversation.findUnique({ where: { id: identity.conversationId } });
    if (!conversation || conversation.id !== identity.conversationId ||
      conversation.participantAId !== identity.participantAId ||
      conversation.participantBId !== identity.participantBId || conversation.state !== "ACTIVE") {
      throw new ForbiddenException("Support conversation is restricted");
    }
    return identity;
  }

  private async supportAttachmentReferences(conversationId: string): Promise<Set<string>> {
    const rows = await this.database.persistentMessage.findMany({
      where: { conversationId }, select: { attachments: true },
    });
    return new Set(rows.flatMap((row: { attachments?: unknown }) => parseSupportAttachments(row.attachments).map((item) => item.id)));
  }

  private async assertSupportAttachmentLinked(conversationId: string, id: string): Promise<void> {
    const rows = await this.database.persistentMessage.findMany({
      where: { conversationId, attachments: { contains: id } }, select: { attachments: true },
    });
    if (!rows.some((row: { attachments?: unknown }) => parseSupportAttachments(row.attachments).some((item) => item.id === id))) {
      throw new NotFoundException("Attachment not found");
    }
  }

  async supportThread(userId: string, page = 1, limit = 100) {
    const identity = this.supportConversationIdentity(userId);
    const conversation = await this.database.messageConversation.findUnique({
      where: { id: identity.conversationId },
    });
    if (!conversation) return { conversationId: identity.conversationId, page, limit, messages: [] };
    if (
      conversation.participantAId !== identity.participantAId ||
      conversation.participantBId !== identity.participantBId ||
      conversation.state !== "ACTIVE"
    ) throw new ForbiddenException("Support conversation is restricted");
    const messages = await this.database.persistentMessage.findMany({
      where: { conversationId: identity.conversationId },
      skip: (page - 1) * limit,
      take: limit,
      orderBy: [{ sequence: "asc" }, { createdAt: "asc" }, { id: "asc" }],
    });
    return { conversationId: identity.conversationId, page, limit, messages: messages.map((message) => this.supportMessageResponse(message)) };
  }

  private supportMessageResponse<T extends { attachments?: unknown }>(message: T) {
    return { ...message, attachments: parseSupportAttachments(message.attachments) };
  }

  async uploadSupportAttachment(userId: string, file?: SupportUpload): Promise<SupportAttachment> {
    const identity = await this.supportConversation(userId, true);
    const referenced = await this.supportAttachmentReferences(identity.conversationId);
    await this.attachmentStorage.cleanupExpired(userId, referenced);
    return this.attachmentStorage.upload(userId, file, referenced);
  }

  async getSupportAttachment(userId: string, id: string) {
    const identity = await this.supportConversation(userId, false);
    await this.assertSupportAttachmentLinked(identity.conversationId, id);
    return this.attachmentStorage.read(userId, id);
  }

  async uploadAdminSupportAttachment(userId: string, file?: SupportUpload): Promise<SupportAttachment> {
    const recipient = await this.database.user.findFirst({ where: { id: userId, role: Role.USER }, select: { id: true } });
    if (!recipient) throw new NotFoundException("Client not found");
    const identity = await this.supportConversation(userId, false);
    const referenced = await this.supportAttachmentReferences(identity.conversationId);
    await this.attachmentStorage.cleanupExpired(userId, referenced);
    return this.attachmentStorage.upload(userId, file, referenced);
  }

  async getAdminSupportAttachment(userId: string, id: string) {
    const recipient = await this.database.user.findFirst({ where: { id: userId, role: Role.USER }, select: { id: true } });
    if (!recipient) throw new NotFoundException("Client not found");
    const identity = await this.supportConversation(userId, false);
    await this.assertSupportAttachmentLinked(identity.conversationId, id);
    return this.attachmentStorage.read(userId, id);
  }

  async getSupportMessageByIntent(userId: string, idempotencyKey: string) {
    if (typeof idempotencyKey !== 'string' || !idempotencyKey.trim() || idempotencyKey.length > 128) {
      throw new BadRequestException('Support message idempotency key is invalid');
    }
    const identity = this.supportConversationIdentity(userId);
    const id = this.id(`message:${userId}:${NEXI_SUPPORT_CHANNEL_ID}`, idempotencyKey);
    const row = await this.database.persistentMessage.findUnique({ where: { id } });
    if (!row) return null;
    if (row.conversationId !== identity.conversationId || row.senderId !== userId || row.recipientId !== NEXI_SUPPORT_CHANNEL_ID) {
      throw new ForbiddenException('Support message ownership mismatch');
    }
    return this.supportMessageResponse(row);
  }

  async sendSupportMessage(userId: string, body: string, idempotencyKey: string, attachmentIds: string[] = []) {
    const messageBody = body.trim();
    if (!messageBody && !attachmentIds.length) throw new BadRequestException("Message body or attachment is required");
    if (attachmentIds.length > SUPPORT_ATTACHMENT_MAX_COUNT || new Set(attachmentIds).size !== attachmentIds.length) {
      throw new BadRequestException(`A message may include up to ${SUPPORT_ATTACHMENT_MAX_COUNT} unique attachments`);
    }
    const messageId = this.id(`message:${userId}:${NEXI_SUPPORT_CHANNEL_ID}`, idempotencyKey);
    const existing = await this.database.persistentMessage.findUnique({ where: { id: messageId } });
    if (existing) {
      const activeIdentity = await this.supportConversation(userId, false);
      const attachments = parseSupportAttachments(existing.attachments);
      const attachmentIdsMatch = attachments.length === attachmentIds.length &&
        attachments.every((attachment, index) => attachment.id === attachmentIds[index]) &&
        (existing.attachments == null || attachments.length > 0 || attachmentIds.length === 0);
      if (existing.conversationId !== activeIdentity.conversationId || existing.senderId !== userId ||
        existing.recipientId !== NEXI_SUPPORT_CHANNEL_ID || existing.body !== messageBody || !attachmentIdsMatch) {
        throw new ConflictException("Message idempotency key was already used with a different payload");
      }
      return this.supportMessageResponse(existing);
    }
    const attachments = attachmentIds.length
      ? await this.attachmentStorage.resolve(userId, attachmentIds)
      : [];
    await this.supportConversation(userId, true);
    const message = await this.sendMessage(userId, NEXI_SUPPORT_CHANNEL_ID, messageBody, idempotencyKey, attachments.length ? attachments : undefined);
    return this.supportMessageResponse(message);
  }

  async sendMessage(
    senderId: string,
    recipientId: string,
    body: string,
    key: string,
    attachments?: unknown,
    adminAudit?: { id: string; adminId: string; target: string; details: string },
  ) {
    const messageId = this.id(`message:${senderId}:${recipientId}`, key);
    const identity = this.conversationIdentity(senderId, recipientId);
    const serializedAttachments = attachments === undefined ? null : JSON.stringify(attachments);
    const expected = { conversationId: identity.conversationId, senderId, recipientId, body, attachments: serializedAttachments };
    let created: boolean;
    if (this.sqliteCommunications.isEnabled()) {
      created = await this.sqliteCommunications.sendMessage({
        id: messageId,
        ...identity,
        senderId,
        recipientId,
        body,
        attachments,
        idempotencyKey: `message:${messageId}`,
        adminAudit,
      });
    } else created = await this.persistPrismaMessage(messageId, expected, identity, adminAudit);
    const message = await this.database.persistentMessage.findUnique({
      where: { id: messageId },
    });
    if (!message) throw new ForbiddenException("Conversation is restricted");
    this.assertMessageMatches(message, expected);
    if (created) await this.publishRealtimeEvent("MESSAGE_SENT", message.id, {
      conversationId: identity.conversationId,
      senderId,
      recipientId,
      sequence: message.sequence,
    });
    return adminAudit ? { ...message, auditId: adminAudit.id } : message;
  }

  private async persistPrismaMessage(
    messageId: string,
    expected: { conversationId: string; senderId: string; recipientId: string; body: string; attachments: string | null },
    identity: { conversationId: string; participantAId: string; participantBId: string },
    adminAudit?: { id: string; adminId: string; target: string; details: string },
  ): Promise<boolean> {
    return this.database.$transaction(async (tx: any) => {
      const previous = await tx.persistentMessage.findUnique({ where: { id: messageId } });
      if (adminAudit && previous) {
        const audit = await tx.adminAuditLog.findUnique({ where: { id: adminAudit.id } });
        if (!audit || audit.adminId !== adminAudit.adminId || audit.action !== "ADMIN_MESSAGE_SENT" ||
            audit.target !== adminAudit.target || audit.details !== adminAudit.details)
          throw new ConflictException("Original Admin message audit receipt is missing or mismatched");
      }
      const conversation = await tx.messageConversation.upsert({
        where: { participantAId_participantBId: { participantAId: identity.participantAId, participantBId: identity.participantBId } },
        update: { updatedAt: new Date() },
        create: { id: identity.conversationId, participantAId: identity.participantAId, participantBId: identity.participantBId },
      });
      if (conversation.state !== "ACTIVE") throw new ForbiddenException("Conversation is restricted");
      const last = await tx.persistentMessage.findFirst({
        where: { conversationId: identity.conversationId }, orderBy: { sequence: "desc" }, select: { sequence: true },
      });
      const message = await tx.persistentMessage.upsert({
        where: { id: messageId }, update: {},
        create: { id: messageId, ...expected, sequence: (last?.sequence ?? 0) + 1 },
      });
      this.assertMessageMatches(message, expected);
      await tx.eventOutbox.upsert({
        where: { idempotencyKey: `message:${messageId}` }, update: {},
        create: {
          id: this.id("event-outbox", `message:${messageId}`), idempotencyKey: `message:${messageId}`,
          aggregateType: "PERSISTENT_MESSAGE", aggregateId: messageId, eventType: "MESSAGE_SENT", eventVersion: 1,
          correlationId: `message:${messageId}`,
          payload: JSON.stringify({ conversationId: identity.conversationId, senderId: expected.senderId, recipientId: expected.recipientId }),
        },
      });
      if (adminAudit && !previous)
        await tx.adminAuditLog.create({
          data: {
            id: adminAudit.id, adminId: adminAudit.adminId,
            action: "ADMIN_MESSAGE_SENT", target: adminAudit.target,
            details: adminAudit.details,
          },
        });
      return !previous;
    });
  }

  private assertMessageMatches(
    message: { conversationId?: string | null; senderId: string; recipientId: string; body: string; attachments?: unknown },
    expected: { conversationId: string; senderId: string; recipientId: string; body: string; attachments: string | null },
  ) {
    if (message.conversationId !== expected.conversationId || message.senderId !== expected.senderId ||
      message.recipientId !== expected.recipientId || message.body !== expected.body || message.attachments !== expected.attachments) {
      throw new ConflictException("Message idempotency key was already used with a different payload");
    }
  }

  async markMessageRead(userId: string, messageId: string) {
    const updated = await this.sqliteCommunications.markMessageRead(userId, messageId);
    if (!updated) throw new NotFoundException("Message not found");
    const message = await this.d1.persistentMessage.findUnique({
      where: { id: messageId },
    });
    if (!message) throw new NotFoundException("Message not found");
    await this.publishRealtimeEvent("MESSAGE_READ", messageId, {
      userId,
      senderId: message.senderId,
      recipientId: message.recipientId,
    });
    return message;
  }

  async listMessages(userId: string, page = 1, limit = 25) {
    const skip = (page - 1) * limit;
    return this.database.persistentMessage.findMany({
      where: { OR: [{ senderId: userId }, { recipientId: userId }] },
      skip,
      take: limit,
      orderBy: [{ createdAt: "desc" }, { sequence: "desc" }],
    });
  }

  async listConversations(userId: string, page = 1, limit = 25) {
    const conversations = await this.database.messageConversation.findMany({
      where: {
        OR: [{ participantAId: userId }, { participantBId: userId }],
      },
      skip: (page - 1) * limit,
      take: limit,
      orderBy: { updatedAt: "desc" },
      include: {
        messages: { orderBy: [{ sequence: "asc" }, { createdAt: "asc" }] },
      },
    });
    return conversations.map((conversation) => {
      const counterpartId =
        conversation.participantAId === userId
          ? conversation.participantBId
          : conversation.participantAId;
      const unread = conversation.messages.some(
        (message) => message.recipientId === userId && !message.readAt,
      );
      const last = conversation.messages[conversation.messages.length - 1];
      return {
        id: conversation.id,
        counterpartId,
        state: conversation.state,
        readState: unread ? "UNREAD" : "READ",
        deliveryState: last?.deliveryState ?? "SENT",
        updatedAt: conversation.updatedAt,
        messages: conversation.messages,
      };
    });
  }

  async reportConversation(
    userId: string,
    conversationId: string,
    reason: string,
    messageId?: string,
  ) {
    const conversation = await this.database.messageConversation.findUnique({
      where: { id: conversationId },
    });
    if (
      !conversation ||
      (conversation.participantAId !== userId &&
        conversation.participantBId !== userId)
    ) {
      throw new NotFoundException("Conversation not found");
    }
    if (messageId) {
      const message = await this.database.persistentMessage.findFirst({
        where: { id: messageId, conversationId },
      });
      if (!message) throw new NotFoundException("Message not found");
    }
    const reportedUserId =
      conversation.participantAId === userId
        ? conversation.participantBId
        : conversation.participantAId;
    const moderationCase = await this.database.messageModerationCase.create({
      data: {
        conversationId,
        messageId,
        reporterId: userId,
        reportedUserId,
        reason,
      },
    });
    await this.durableEvent(
      `message-moderation:${moderationCase.id}`,
      "MESSAGE_MODERATION",
      moderationCase.id,
      "MESSAGE_MODERATION_REPORTED",
      { conversationId, messageId, reporterId: userId, reportedUserId },
    );
    return moderationCase;
  }

  async adminMessageModeration(page = 1, limit = 100) {
    return this.database.messageModerationCase.findMany({
      skip: (page - 1) * limit,
      take: limit,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      include: { conversation: { select: { state: true } } },
    });
  }

  async resolveMessageModeration(
    id: string,
    adminId: string,
    input: ResolveMessageModerationInput,
  ) {
    const current = await this.database.messageModerationCase.findUnique({ where: { id } });
    if (!current) throw new NotFoundException("Moderation case not found");
    const eventKey = `message-moderation:${id}:${input.idempotencyKey}`;
    const eventPayload = {
      status: input.status,
      conversationId: current.conversationId,
      reviewedById: adminId,
      conversationState: input.conversationState ?? null,
      resolution: input.resolution ?? null,
    };
    const auditId = this.id("message-moderation-audit", eventKey);
    const reason = input.reason?.trim();
    if (input.reason !== undefined && !reason)
      throw new BadRequestException("An audit reason is required");
    const auditDetails = JSON.stringify({ idempotencyKey: input.idempotencyKey, ...eventPayload, ...(reason ? { reason } : {}) });
    // Missing reason is supported only for an existing exact legacy receipt, not a new decision.
    if (!reason) {
      const prior = await this.database.adminAuditLog.findUnique({ where: { id: auditId } });
      if (!prior || prior.adminId !== adminId || prior.action !== "MESSAGE_MODERATION_RESOLVED" ||
          prior.target !== id || prior.details !== auditDetails)
        throw new BadRequestException("An audit reason is required for new moderation decisions");
    }
    const result = this.sqliteCommunications.isEnabled()
      ? await this.resolveMessageModerationWithSqlite(id, current.conversationId, adminId, input, auditId, auditDetails)
      : await this.resolveMessageModerationWithTransaction(id, current.conversationId, adminId, input, eventKey, eventPayload, auditId, auditDetails);
    if (!result.replayed) {
      await this.publishRealtimeEvent("MESSAGE_MODERATION_UPDATED", id, {
        conversationId: current.conversationId,
        status: input.status,
        conversationState: input.conversationState,
      });
    }
    return { ...result, ok: true, acceptedStatus: input.status,
      acceptedConversationState: input.conversationState ?? null,
      acceptedResolution: input.resolution ?? null, acceptedReason: reason ?? null };
  }

  private async resolveMessageModerationWithSqlite(
    id: string,
    conversationId: string,
    adminId: string,
    input: ResolveMessageModerationInput,
    auditId: string,
    auditDetails: string,
  ) {
    const receipt = await this.sqliteCommunications.resolveMessageModeration({
      id, conversationId, adminId,
      status: input.status, resolution: input.resolution, reason: input.reason?.trim(),
      conversationState: input.conversationState,
      idempotencyKey: input.idempotencyKey, auditId, auditDetails,
    });
    const updated = await this.database.messageModerationCase.findUnique({ where: { id } });
    if (!updated) throw new ServiceUnavailableException("Moderation receipt readback is unresolved");
    return { ...updated, auditId, replayed: receipt.replayed };
  }

  private async resolveMessageModerationWithTransaction(
    id: string,
    conversationId: string,
    adminId: string,
    input: ResolveMessageModerationInput,
    eventKey: string,
    eventPayload: Record<string, unknown>,
    auditId: string,
    auditDetails: string,
  ) {
    return this.database.$transaction(async (tx: any) => {
      const prior = await tx.eventOutbox.findUnique({ where: { idempotencyKey: eventKey } });
      if (prior) {
        const audit = await tx.adminAuditLog.findUnique({ where: { id: auditId } });
        if (prior.aggregateType !== "MESSAGE_MODERATION" ||
            prior.aggregateId !== id ||
            prior.eventType !== "MESSAGE_MODERATION_RESOLVED" ||
            prior.payload !== JSON.stringify(eventPayload) ||
            !audit || audit.adminId !== adminId || audit.target !== id ||
            audit.action !== "MESSAGE_MODERATION_RESOLVED" || audit.details !== auditDetails)
          throw new ConflictException("Moderation key belongs to a different original request");
        const row = await tx.messageModerationCase.findUnique({ where: { id } });
        if (!row) throw new NotFoundException("Moderation case not found");
        return { ...row, auditId, replayed: true };
      }
      if (!input.reason?.trim()) throw new BadRequestException("An audit reason is required for new moderation decisions");
      if (input.conversationState) {
        await tx.messageConversation.update({
          where: { id: conversationId },
          data: { state: input.conversationState },
        });
      }
      const updated = await tx.messageModerationCase.update({
        where: { id },
        data: { status: input.status, resolution: input.resolution, reviewedById: adminId },
      });
      await tx.eventOutbox.create({
        data: {
          id: randomUUID(), idempotencyKey: eventKey,
          aggregateType: "MESSAGE_MODERATION", aggregateId: id,
          eventType: "MESSAGE_MODERATION_RESOLVED",
          correlationId: eventKey, payload: JSON.stringify(eventPayload),
        },
      });
      await tx.adminAuditLog.create({
        data: {
          id: auditId, adminId, action: "MESSAGE_MODERATION_RESOLVED",
          target: id, details: auditDetails,
        },
      });
      return { ...updated, auditId, replayed: false };
    });
  }

  async adminMessages(page = 1, limit = 100) {
    const rows = await this.database.persistentMessage.findMany({
      skip: (page - 1) * limit,
      take: limit,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      include: { conversation: { select: { participantAId: true, participantBId: true } } },
    });
    return rows.map((message: any) => {
      const conversation = message.conversation;
      const supportCustomerId = conversation?.participantAId === NEXI_SUPPORT_CHANNEL_ID
        ? conversation.participantBId
        : conversation?.participantBId === NEXI_SUPPORT_CHANNEL_ID
          ? conversation.participantAId
          : message.recipientId === NEXI_SUPPORT_CHANNEL_ID
            ? message.senderId
            : message.senderId === NEXI_SUPPORT_CHANNEL_ID
              ? message.recipientId
              : undefined;
      return {
        ...message,
        conversationId: message.conversationId ?? (supportCustomerId
          ? this.supportConversationIdentity(supportCustomerId).conversationId
          : message.conversationId),
        supportCustomerId,
      };
    });
  }

  async sendAdminMessage(
    adminId: string,
    input: { recipientId: string; body?: string; reason: string; idempotencyKey: string; conversationId?: string; attachmentIds?: string[] },
  ) {
    const reason = input.reason.trim();
    const body = input.body?.trim() ?? "";
    if (!reason) throw new BadRequestException("An audit reason is required");
    if (input.recipientId === adminId) throw new BadRequestException("An admin cannot message their own account");
    const recipient = await this.database.user.findFirst({
      where: { id: input.recipientId, role: Role.USER },
      select: { id: true },
    });
    if (!recipient) throw new NotFoundException("Client not found");
    if (!body && !input.attachmentIds?.length) throw new BadRequestException("Message body or attachment is required");
    // Historical direct messages remain historical. Recover the original
    // operator receipt rather than rerouting an old key into Support.
    const auditId = this.id(`admin-message-audit:${adminId}:${input.recipientId}`, input.idempotencyKey);
    const oldMessageId = this.id(`message:${adminId}:${input.recipientId}`, input.idempotencyKey);
    const oldAudit = await this.database.adminAuditLog.findUnique({ where: { id: auditId } });
    const oldDetails = JSON.stringify({ messageId: oldMessageId, reason, idempotencyKey: input.idempotencyKey });
    if (oldAudit && oldAudit.details === oldDetails) {
      if (input.conversationId || input.attachmentIds?.length || oldAudit.adminId !== adminId ||
          oldAudit.action !== "ADMIN_MESSAGE_SENT" || oldAudit.target !== input.recipientId)
        throw new ConflictException("Original Admin message key belongs to a different request");
      const oldMessage = await this.database.persistentMessage.findUnique({ where: { id: oldMessageId } });
      if (!oldMessage) throw new ConflictException("Original Admin message receipt is unavailable");
      this.assertMessageMatches(oldMessage, { conversationId: this.conversationIdentity(adminId, input.recipientId).conversationId, senderId: adminId, recipientId: input.recipientId, body, attachments: null });
      return { ...oldMessage, auditId };
    }
    const supportMessageId = this.id(`message:${NEXI_SUPPORT_CHANNEL_ID}:${input.recipientId}`, input.idempotencyKey);
    if (oldAudit && (oldAudit.adminId !== adminId || oldAudit.action !== "ADMIN_MESSAGE_SENT" || oldAudit.target !== input.recipientId ||
        oldAudit.details !== JSON.stringify({ messageId: supportMessageId, reason, idempotencyKey: input.idempotencyKey })))
      throw new ConflictException("Original Admin message key belongs to a different request");
    if (oldAudit) {
      const original = await this.database.persistentMessage.findUnique({ where: { id: supportMessageId } });
      const identity = this.supportConversationIdentity(input.recipientId);
      const expectedIds = input.attachmentIds ?? [];
      const originalAttachments = parseSupportAttachments(original?.attachments);
      if (!original || (input.conversationId && input.conversationId !== identity.conversationId) ||
          original.conversationId !== identity.conversationId || original.senderId !== NEXI_SUPPORT_CHANNEL_ID ||
          original.recipientId !== input.recipientId || original.body !== body ||
          originalAttachments.length !== expectedIds.length ||
          !originalAttachments.every((attachment, index) => attachment.id === expectedIds[index]))
        throw new ConflictException("Original Admin message receipt differs from this request");
      return { ...original, auditId };
    }
    const { senderId, attachments } = await this.resolveAdminMessageRoute(input);
    if (!body && !attachments?.length) throw new BadRequestException("Message body or attachment is required");
    const messageId = this.id(`message:${senderId}:${input.recipientId}`, input.idempotencyKey);
    const audit = {
      id: auditId,
      adminId, target: input.recipientId,
      details: JSON.stringify({ messageId, reason, idempotencyKey: input.idempotencyKey }),
    };
    return this.sendMessage(
      senderId, input.recipientId, body, input.idempotencyKey, attachments, audit,
    );
  }

  private async resolveAdminMessageRoute(input: { recipientId: string; conversationId?: string; attachmentIds?: string[] }) {
    const identity = this.supportConversationIdentity(input.recipientId);
    if (input.conversationId && input.conversationId !== identity.conversationId) throw new ForbiddenException("Admin reply does not match the customer's support conversation");
    await this.supportConversation(input.recipientId, true);
    const attachments = input.attachmentIds?.length
      ? await this.attachmentStorage.resolve(input.recipientId, input.attachmentIds)
      : [];
    return { senderId: NEXI_SUPPORT_CHANNEL_ID, attachments: attachments.length ? attachments : undefined };
  }

  async markAdminMessageRead(adminId: string, messageId: string) {
    const message = await this.database.persistentMessage.findUnique({ where: { id: messageId } });
    if (!message) throw new NotFoundException("Message not found");
    if (message.recipientId === NEXI_SUPPORT_CHANNEL_ID && message.conversationId) {
      const conversation = await this.database.messageConversation.findUnique({ where: { id: message.conversationId } });
      const isSupport = conversation?.participantAId === NEXI_SUPPORT_CHANNEL_ID || conversation?.participantBId === NEXI_SUPPORT_CHANNEL_ID;
      if (isSupport) return this.markMessageRead(NEXI_SUPPORT_CHANNEL_ID, messageId);
    }
    if (message.recipientId === adminId) return this.markMessageRead(adminId, messageId);
    throw new NotFoundException("Message not found");
  }

  async adminNotifications(page = 1, limit = 100) {
    return this.database.notification.findMany({
      skip: (page - 1) * limit, take: limit,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    });
  }

  private async createAndPublishNotification(data: { userId: string; type: string; title: string; body: string; idempotencyKey: string; reason?: string; metadata?: Record<string, unknown> }, source: "admin" | "system", adminId?: string) {
    if (source === "admin" && !adminId)
      throw new ForbiddenException("Admin notification requires an authenticated operator");
    if (source === "admin" && !data.reason?.trim())
      throw new BadRequestException("Admin notification requires an audit reason");
    const notificationKey = source === "system" ? `notification:system:${this.id("source-event", data.idempotencyKey)}` : data.idempotencyKey;
    const id = this.id(`${source}-notification`, notificationKey);
    let notification: any;
    const receipt = await this.sqliteCommunications.createNotification({
        id,
        userId: data.userId,
        type: data.type,
        title: data.title,
        body: data.body,
        ...(data.metadata ? { metadata: data.metadata } : {}),
        idempotencyKey: notificationKey,
        eventType: "NOTIFICATION_SENT",
        ...(adminId ? { adminId, reason: data.reason } : {}),
    });
    notification = await this.database.notification.findUnique({ where: { id } });
    if (!notification) {
      if (source === "admin") throw new ServiceUnavailableException("Original notification readback is unavailable");
      throw new BadRequestException("Notification was not materialized");
    }
    // INSERT OR IGNORE is safe for identical retries, but must never turn a
    // reused idempotency key into a successful notification for another user.
    if (notification.userId !== data.userId || notification.type !== data.type ||
        notification.title !== data.title || notification.body !== data.body) {
      if (source === "admin") throw new ServiceUnavailableException("Original notification readback differs");
      throw new BadRequestException("Notification idempotency key was already used");
    }
    if (source === "admin" && receipt.auditId !== id)
      throw new ServiceUnavailableException("Original notification audit receipt is unavailable");
    if (!receipt.replayed)
      await this.publishRealtimeEvent("NOTIFICATION_SENT", id, { userId: data.userId, type: data.type });
    return source === "admin" ? { ...notification, auditId:receipt.auditId, ok:true, replayed:receipt.replayed } : notification;
  }

  async sendAdminNotification(data: { userId: string; type: string; title: string; body: string; idempotencyKey: string; reason: string }, adminId: string) {
    return this.createAndPublishNotification(data, "admin", adminId);
  }

  async sendSystemNotification(data: { userId: string; type: string; title: string; body: string; idempotencyKey: string; metadata?: Record<string, unknown> }) {
    // The persisted Public settings apply only to optional event categories.
    // Security and account-critical notices remain visible regardless of opt-outs.
    const type = data.type.toUpperCase();
    const preferenceKey = type === "MARGIN_LIQUIDATED" ? null
      : /^(SPOT|BINARY|MARGIN)/.test(type) ? "tradeEvents"
      : /^(TRANSFER|DEPOSIT|WITHDRAWAL|CONVERSION|MINING)/.test(type) ? "walletEvents"
      : null;
    if (preferenceKey) {
      const row = await this.database.userPreference.findUnique({
        where: { userId: data.userId },
        select: { notificationSettings: true },
      });
      if (row?.notificationSettings) {
        let settings: Record<string, unknown> | null = null;
        try { settings = JSON.parse(row.notificationSettings) as Record<string, unknown>; }
        catch { /* Malformed optional preferences cannot poison durable financial event delivery. */ }
        if (settings?.[preferenceKey] === false) return null;
      }
    }
    return this.createAndPublishNotification(data, "system");
  }

  async snapshot(userId: string) {
    const [messages, notifications] = await Promise.all([
      this.listMessages(userId, 1, 25),
      this.listNotifications(userId, 1, 25),
    ]);
    return {
      messages,
      notifications,
      capturedAt: new Date().toISOString(),
    };
  }

  async unreadNotificationCount(userId: string): Promise<{ count: number }> {
    return { count: await this.database.notification.count({ where: { userId, readAt: null } }) };
  }

  async listNotifications(userId: string, page = 1, limit = 25) {
    return this.database.notification.findMany({
      where: { userId },
      skip: (page - 1) * limit,
      take: limit,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    });
  }
  async markAllNotificationsRead(userId: string): Promise<{ ok: true; markedCount: number }> {
    const operationId = randomUUID();
    const markedCount = await this.sqliteCommunications.markAllNotificationsRead(userId, {
      idempotencyKey: "notification-read-all:" + operationId,
      aggregateType: "NOTIFICATION_INBOX",
      aggregateId: userId,
      eventType: "NOTIFICATION_READ_ALL",
      payload: { userId },
    });
    if (markedCount > 0) await this.publishRealtimeEvent("NOTIFICATION_READ_ALL", operationId, { userId });
    return { ok: true, markedCount };
  }

  async markNotificationRead(userId: string, id: string) {
    const changed = await this.sqliteCommunications.markNotificationRead(userId, id, {
        idempotencyKey: "notification-read:" + id + ":" + userId,
        aggregateId: id,
        eventType: "NOTIFICATION_READ",
        payload: { userId },
    });
    if (!changed) throw new NotFoundException("Notification not found");
    const notification = await this.database.notification.findUnique({
      where: { id },
    });
    await this.publishRealtimeEvent("NOTIFICATION_READ", id, { userId });
    return notification;
  }

  private contentLocalizations(value: unknown): Record<string, Record<string, unknown>> {
    let parsed = value;
    if (typeof value === "string") {
      try {
        parsed = JSON.parse(value);
      } catch {
        return {};
      }
    }
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    return Object.fromEntries(
      Object.entries(parsed).filter(([, content]) => content !== null && typeof content === "object" && !Array.isArray(content)),
    ) as Record<string, Record<string, unknown>>;
  }

  private localizedContent<T extends Record<string, any>>(
    record: T,
    locale?: string,
  ): T & { localizations: Record<string, Record<string, unknown>> } {
    const localizations = this.contentLocalizations(record.localizations);
    const normalized = locale?.toLowerCase().split("-")[0];
    const localized = normalized ? localizations[normalized] : undefined;
    // Localizations are presentation text, not an alternative source of identity or lifecycle state.
    const text = Object.fromEntries(
      ["title", "body", "summary"]
        .filter((field) => Object.hasOwn(record, field) && typeof localized?.[field] === "string")
        .map((field) => [field, localized![field]]),
    );
    return { ...record, ...text, localizations };
  }

  async announcements(locale?: string) {
    const now = new Date().toISOString();
    const rows = await this.database.$transaction(async (tx: any) => {
      const ids = await tx.$queryRawUnsafe(
        `SELECT "id" FROM "Announcement" WHERE "published"=1
          AND ("startsAt" IS NULL OR ${contentInstantSql('"startsAt"')}<=julianday(?))
          AND ("endsAt" IS NULL OR ${contentInstantSql('"endsAt"')}>julianday(?))
          ORDER BY "pinned" DESC, "pinOrder" ASC, ${contentInstantSql('"createdAt"')} DESC, "id" ASC`,
        now, now,
      ) as Array<{ id: string }>;
      const byId = new Map<string, any>();
      for (let offset = 0; offset < ids.length; offset += 500) {
        const page = await tx.announcement.findMany({ where: { id: { in: ids.slice(offset, offset + 500).map(row => row.id) } } });
        for (const row of page) byId.set(row.id, row);
      }
      return ids.map(({ id }) => {
        const row = byId.get(id);
        if (!row) throw new ServiceUnavailableException("Announcement snapshot is incomplete");
        return row;
      });
    });
    return rows.map((row: any) => this.localizedContent(row, locale));
  }
  async createAnnouncement(data: {
    title: string;
    body: string;
    targeting?: unknown;
    localizations?: unknown;
    published?: boolean;
    pinned?: boolean;
    pinOrder?: number;
    startsAt?: string | null;
    endsAt?: string | null;
    reason?: string;
    idempotencyKey?: string;
  }, adminId: string) {
    const key = data.idempotencyKey ?? randomUUID();
    const id = this.id("announcement", key);
    const auditId = this.id("announcement-audit:" + adminId, "announcement:" + id);
    const values: Record<string, string | number | null> = {
      title: data.title,
      body: data.body,
      targeting: data.targeting === undefined ? null : JSON.stringify(data.targeting),
      localizations: data.localizations === undefined ? null : JSON.stringify(data.localizations),
      published: data.published ? 1 : 0,
      pinned: data.pinned ? 1 : 0,
      pinOrder: data.pinOrder ?? 0,
      startsAt: data.startsAt ? new Date(data.startsAt).getTime() : null,
      endsAt: data.endsAt ? new Date(data.endsAt).getTime() : null,
    };
    const intentHash = createHash("sha256")
      .update(JSON.stringify({ values, reason: data.reason ?? null })).digest("hex");
    const replayed=await this.sqliteCommunications.mutateAnnouncementAtomic({
      id, key, intentHash, mode: "create", values: announcementPersistenceValues(values), published: Boolean(data.published),
      auditId, adminId, reason: data.reason,
    });
    const announcement = await this.database.announcement.findUnique({ where: { id } });
    if (!announcement) throw new ServiceUnavailableException("Announcement creation not materialized");
    return { ...announcement, ok:true, auditId, replayed, acceptedKey:key };
  }

  async updateAnnouncement(
    id: string,
    data: {
      title?: string;
      body?: string;
      targeting?: unknown;
      localizations?: unknown;
      published?: boolean;
      pinned?: boolean;
      pinOrder?: number;
      startsAt?: string | null;
      endsAt?: string | null;
      expectedConfiguration?: string;
      reason?: string;
      idempotencyKey: string;
    },
    adminId: string,
  ) {
    const current = await this.database.announcement.findUnique({ where: { id } });
    if (!current) throw new NotFoundException("Announcement not found");
    const update: Record<string, unknown> = {};
    if (data.title !== undefined) update.title = data.title;
    if (data.body !== undefined) update.body = data.body;
    if (data.targeting !== undefined) update.targeting = data.expectedConfiguration!==undefined ? (data.targeting===null?null:JSON.stringify(data.targeting)) : data.targeting as Prisma.InputJsonValue;
    if (data.localizations !== undefined)
      update.localizations = data.expectedConfiguration!==undefined&&data.localizations===null?null:JSON.stringify(data.localizations);
    if (data.published !== undefined) update.published = data.published;
    if (data.pinned !== undefined) update.pinned = data.pinned;
    if (data.pinOrder !== undefined) update.pinOrder = data.pinOrder;
    if (data.startsAt !== undefined) update.startsAt = data.startsAt ? new Date(data.startsAt) : null;
    if (data.endsAt !== undefined) update.endsAt = data.endsAt ? new Date(data.endsAt) : null;
    const values: Record<string, string | number | null> = {};
    for (const [field, value] of Object.entries(update)) {
      values[field] = value instanceof Date ? value.getTime() :
        value === null ? null : typeof value === "boolean" ? Number(value) :
        typeof value === "number" || typeof value === "string" ? value :
        JSON.stringify(value);
    }
    const intentHash = createHash("sha256")
      .update(JSON.stringify({ id, values, reason: data.reason ?? null, ...(data.expectedConfiguration!==undefined?{expectedConfiguration:data.expectedConfiguration}:{}) })).digest("hex");
    // The gateway derives the event type and resulting publication state
    // from the row held by SQLite's BEGIN IMMEDIATE transaction.
    const auditId = this.id("announcement-audit:" + adminId, "announcement:" + id + ":" + data.idempotencyKey);
    const replayed=await this.sqliteCommunications.mutateAnnouncementAtomic({
      id, key: data.idempotencyKey, intentHash, mode: "update", values: announcementPersistenceValues(values), expectedConfiguration:data.expectedConfiguration,
      auditId, adminId, reason: data.reason,
    });
    const announcement = await this.database.announcement.findUnique({ where: { id } });
    if (!announcement) throw new ServiceUnavailableException("Original announcement receipt readback unresolved");
    return { ...announcement, ok:true, auditId, replayed, acceptedKey:data.idempotencyKey };
  }

  async publishAnnouncement(id: string, idempotencyKey: string, reason: string | undefined, adminId: string, expectedConfiguration?:string) {
    return this.updateAnnouncement(id, { published: true, idempotencyKey, reason,expectedConfiguration }, adminId);
  }
  private readonly learnStatuses = new Set([
    "DRAFT",
    "SCHEDULED",
    "PUBLISHED",
    "ARCHIVED",
  ]);

  private learnStatus(status?: string): string {
    const value = status ?? "DRAFT";
    if (!this.learnStatuses.has(value))
      throw new BadRequestException(
        "Learn status must be DRAFT, SCHEDULED, PUBLISHED, or ARCHIVED",
      );
    return value;
  }

  private learnDate(value?: string | Date | null): Date | undefined {
    if (!value) return undefined;
    const date = value instanceof Date ? value : new Date(value);
    if (Number.isNaN(date.getTime()))
      throw new BadRequestException("Learn date is invalid");
    return date;
  }

  private learnInclude() {
    return {
      category: true,
      tags: { include: { tag: true } },
      media: true,
      revisions: { orderBy: { revision: "desc" as const } },
    };
  }

  async learn(locale?: string) {
    const now = new Date().toISOString();
    const articles = await this.database.$transaction(async (tx: any) => {
      const ids = await tx.$queryRawUnsafe(
        `SELECT "id" FROM "LearnContent" WHERE "status"='PUBLISHED' AND "archivedAt" IS NULL
          AND ("scheduledAt" IS NULL OR ${contentInstantSql('"scheduledAt"')}<=julianday(?))
          ORDER BY ${contentInstantSql('"publishedAt"')} DESC, "id" ASC`, now,
      ) as Array<{ id: string }>;
      const byId = new Map<string, any>();
      for (let offset = 0; offset < ids.length; offset += 500) {
        const page = await tx.learnArticle.findMany({
          where: { id: { in: ids.slice(offset, offset + 500).map(row => row.id) } },
          include: { category: true, tags: { include: { tag: true } }, media: true },
        });
        for (const row of page) byId.set(row.id, row);
      }
      return ids.map(({ id }) => {
        const row = byId.get(id);
        if (!row) throw new ServiceUnavailableException("Learn content snapshot is incomplete");
        return row;
      });
    });
    return articles.map((article: any) => this.localizedContent(article, locale));
  }

  async learnDetail(slug: string, locale?: string) {
    const now = new Date().toISOString();
    const article = await this.database.$transaction(async (tx: any) => {
      const ids = await tx.$queryRawUnsafe(
        `SELECT "id" FROM "LearnContent" WHERE "slug"=? AND "status"='PUBLISHED' AND "archivedAt" IS NULL
          AND ("scheduledAt" IS NULL OR ${contentInstantSql('"scheduledAt"')}<=julianday(?))`, slug, now,
      ) as Array<{ id: string }>;
      if (!ids[0]) return null;
      return tx.learnArticle.findUnique({ where: { id: ids[0].id }, include: this.learnInclude() });
    });
    if (!article) throw new NotFoundException("Learn article not found");
    return this.localizedContent(article, locale);
  }

  async listLearnCategories() {
    return this.database.learnCategory.findMany({
      where: { status: "ACTIVE" },
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    });
  }

  async adminLearnCategories() {
    return this.sqliteCommunications.listAdminLearnCategories();
  }

  async adminLearnArticles() {
    const articles = await this.database.learnArticle.findMany({
      orderBy: { updatedAt: "desc" },
      include: this.learnInclude(),
    });
    return articles.map((article) => this.localizedContent(article));
  }

  async createLearnCategory(adminId: string, data: {
    slug: string;
    name: string;
    description?: string;
    sortOrder?: number;
    status?: string;
    reason: string;
    idempotencyKey: string;
  }) {
    const status = data.status ?? "ACTIVE";
    if (!["ACTIVE", "INACTIVE"].includes(status))
      throw new BadRequestException("Learn category status is invalid");
    if (!data.reason.trim() || !data.idempotencyKey)
      throw new BadRequestException("Category creation requires audit reason and idempotency key");
    const id = this.id("learn-category", data.idempotencyKey);
    const auditId = this.id("learn-category-audit:" + adminId, data.idempotencyKey);
    const eventKey = "learn-category:" + id;
    const description = data.description ?? null;
    const sortOrder = data.sortOrder ?? 0;
    const intentHash = createHash("sha256").update(JSON.stringify({
      slug: data.slug, name: data.name, description, sortOrder,
      status, reason: data.reason.trim(), adminId,
    })).digest("hex");
    const details = JSON.stringify({
      reason: data.reason.trim(), idempotencyKey: data.idempotencyKey,
      slug: data.slug, name: data.name, description, sortOrder, status,
    });
    const payload = JSON.stringify({ slug: data.slug, status, intentHash });
    // The deterministic original intent, category and durable notification are
    // committed by the existing single SQLite writer. An incompatible retry
    // fails while the transaction is open.
    const rejected=await this.database.adminAuditLog.findUnique({where:{id:auditId}});
    if(rejected?.action==="LEARN_CATEGORY_CREATED_REJECTED"){
      if(rejected.adminId!==adminId||rejected.target!==id||rejected.details!==details)throw new ConflictException("Learn category original intent differs");
      throw new ConflictException({code:"CONFIGURATION_CHANGED",message:"Learn category slug is already configured.",auditId});
    }
    let replayed=false;
    try {
      const result=await this.d1.atomicBatch([
        {
          sql: 'INSERT OR IGNORE INTO "LearnCategory" ("id","slug","name","description","sortOrder","status","createdAt","updatedAt") VALUES (?,?,?,?,?,?,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP)',
          params: [id, data.slug, data.name, description, sortOrder, status],
        },
        {
          sql: 'INSERT INTO "AdminAuditLog" ("id","adminId","action","target","details","createdAt") SELECT ?,?,\'LEARN_CATEGORY_CREATED\',?,?,CURRENT_TIMESTAMP WHERE changes()=1',
          params: [auditId, adminId, id, details],
        },
        {
          sql: 'INSERT INTO "EventOutbox" ("id","idempotencyKey","aggregateType","aggregateId","eventType","eventVersion","correlationId","payload","state","availableAt","createdAt","updatedAt") SELECT ?,?,\'LEARN_CATEGORY\',?,\'LEARN_CATEGORY_CREATED\',1,?,?,\'PENDING\',CURRENT_TIMESTAMP,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP WHERE changes()=1',
          params: [this.id("learn-category-outbox", id), eventKey, id, eventKey,payload],
        },
        {
          sql: 'INSERT INTO "LearnCategory" ("id","slug","name") SELECT ?,NULL,NULL WHERE NOT EXISTS (SELECT 1 FROM "EventOutbox" WHERE "idempotencyKey"=? AND "aggregateType"=\'LEARN_CATEGORY\' AND "aggregateId"=? AND "eventType"=\'LEARN_CATEGORY_CREATED\' AND json_valid("payload") AND json_extract("payload",\'$.intentHash\')=?) OR NOT EXISTS (SELECT 1 FROM "AdminAuditLog" WHERE "id"=? AND "adminId"=? AND "action"=\'LEARN_CATEGORY_CREATED\' AND "target"=? AND "details"=?)',
          params: ["learn-category-intent-guard:" + randomUUID(), eventKey, id,
            intentHash, auditId, adminId, id, details],
        },
      ]);
      replayed=Number(result[0]?.meta?.changes??0)===0;
    } catch (error) {
      if (error instanceof Error && /NOT NULL constraint failed: LearnCategory\.(slug|name)/i.test(error.message)) {
        await this.d1.atomicBatch([{sql:'INSERT OR IGNORE INTO "AdminAuditLog" ("id","adminId","action","target","details","createdAt") SELECT ?,?,?,?,?,CURRENT_TIMESTAMP WHERE EXISTS (SELECT 1 FROM "LearnCategory" WHERE "slug"=? AND "id"<>?) AND NOT EXISTS (SELECT 1 FROM "EventOutbox" WHERE "idempotencyKey"=?)',
          params:[auditId,adminId,"LEARN_CATEGORY_CREATED_REJECTED",id,details,data.slug,id,eventKey]}]);
        const receipt=await this.database.adminAuditLog.findUnique({where:{id:auditId}});
        if(receipt?.action==="LEARN_CATEGORY_CREATED_REJECTED"&&receipt.adminId===adminId&&receipt.target===id&&receipt.details===details)
          throw new ConflictException({code:"CONFIGURATION_CHANGED",message:"Learn category slug is already configured.",auditId});
        throw new ConflictException("Learn category key or slug belongs to another request");
      }
      throw error;
    }
    const category = await this.database.learnCategory.findUnique({ where: { id } });
    if (!category) throw new ServiceUnavailableException("Learn category creation not materialized");
    return { ...category, ok:true,auditId,replayed,acceptedKey:data.idempotencyKey };
  }

  async updateLearnCategoryStatus(id:string,adminId:string,input:{
    expectedStatus:"ACTIVE"|"INACTIVE";status:"ACTIVE"|"INACTIVE";reason:string;idempotencyKey:string;expectedConfiguration?:string;
  }) {
    const reason=input.reason.trim();
    if(!reason)throw new BadRequestException("An audit reason is required");
    if(!["ACTIVE","INACTIVE"].includes(input.status))throw new BadRequestException("Learn category status is invalid");
    const auditId=this.id(`learn-category-status:${id}:${adminId}`,input.idempotencyKey);
    const eventKey=`learn-category-status:${id}:${input.idempotencyKey}`;
    const details=JSON.stringify({reason,idempotencyKey:input.idempotencyKey,expectedStatus:input.expectedStatus,status:input.status,...(input.expectedConfiguration!==undefined?{expectedConfiguration:input.expectedConfiguration}:{})});
    const payload=JSON.stringify({status:input.status,adminId,auditId});
    const prior=await this.database.adminAuditLog.findUnique({where:{id:auditId}});
    if(prior) {
      if(prior.adminId!==adminId||prior.target!==id||prior.details!==details)throw new ConflictException("Learn category original intent differs");
      if(prior.action==="LEARN_CATEGORY_STATUS_UPDATED_REJECTED")throw new ConflictException({code:"CONFIGURATION_CHANGED",message:"Learn category changed since review.",auditId});
      const event=await this.database.eventOutbox.findUnique({where:{idempotencyKey:eventKey}});
      if(prior.action!=="LEARN_CATEGORY_STATUS_UPDATED"||!event||event.aggregateId!==id||event.aggregateType!=="LEARN_CATEGORY"||event.eventType!=="LEARN_CATEGORY_STATUS_UPDATED"||event.payload!==payload)
        throw new ConflictException("Original Learn category audit/outbox receipt is missing or mismatched");
      const current=await this.database.learnCategory.findUnique({where:{id}});
      if(!current)throw new ServiceUnavailableException("Original category readback unresolved");
      return {...current,ok:true,auditId,replayed:true,acceptedKey:input.idempotencyKey};
    }
    if(!input.expectedConfiguration)throw new BadRequestException("Reviewed Learn category configuration is required for new decisions");
    const eventId=randomUUID();
    const newEvent='EXISTS (SELECT 1 FROM "EventOutbox" WHERE "id"=? AND "idempotencyKey"=?)';
    let replayed=false;
    try{
      const result=await this.d1.atomicBatch([
        {sql:`INSERT OR IGNORE INTO "EventOutbox" ("id","idempotencyKey","aggregateType","aggregateId","eventType","eventVersion","correlationId","payload","state","availableAt","createdAt","updatedAt") SELECT ?,?,'LEARN_CATEGORY',?,'LEARN_CATEGORY_STATUS_UPDATED',1,?,?,'PENDING',CURRENT_TIMESTAMP,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP FROM "LearnCategory" WHERE "id"=? AND "status"=? AND ${learnCategoryReviewSql}=? AND NOT EXISTS (SELECT 1 FROM "AdminAuditLog" WHERE "id"=?)`,params:[eventId,eventKey,id,eventKey,payload,id,input.expectedStatus,input.expectedConfiguration,auditId]},
        {sql:'UPDATE "LearnCategory" SET "status"=?,"updatedAt"=CURRENT_TIMESTAMP WHERE "id"=? AND '+newEvent,params:[input.status,id,eventId,eventKey]},
        {sql:'INSERT INTO "AdminAuditLog" ("id","adminId","action","target","details","createdAt") SELECT ?,?,?,?,?,CURRENT_TIMESTAMP WHERE '+newEvent,params:[auditId,adminId,"LEARN_CATEGORY_STATUS_UPDATED",id,details,eventId,eventKey]},
        {sql:'INSERT INTO "LearnCategory" ("id","slug","name") SELECT ?,NULL,NULL WHERE NOT EXISTS (SELECT 1 FROM "EventOutbox" WHERE "idempotencyKey"=? AND "aggregateId"=? AND "aggregateType"=\'LEARN_CATEGORY\' AND "eventType"=\'LEARN_CATEGORY_STATUS_UPDATED\' AND "payload"=?) OR NOT EXISTS (SELECT 1 FROM "AdminAuditLog" WHERE "id"=? AND "adminId"=? AND "target"=? AND "action"=\'LEARN_CATEGORY_STATUS_UPDATED\' AND "details"=?)',params:[randomUUID(),eventKey,id,payload,auditId,adminId,id,details]},
      ]);
      replayed=Number(result[0]?.meta?.changes??0)===0;
    }catch(error){
      if(error instanceof Error&&/NOT NULL constraint failed: LearnCategory\.(slug|name)/i.test(error.message)){
        await this.d1.atomicBatch([{sql:`INSERT OR IGNORE INTO "AdminAuditLog" ("id","adminId","action","target","details","createdAt") SELECT ?,?,?,?,?,CURRENT_TIMESTAMP FROM "LearnCategory" WHERE "id"=? AND ${learnCategoryReviewSql}<>? AND NOT EXISTS (SELECT 1 FROM "EventOutbox" WHERE "idempotencyKey"=?)`,params:[auditId,adminId,"LEARN_CATEGORY_STATUS_UPDATED_REJECTED",id,details,id,input.expectedConfiguration,eventKey]}]);
        const rejection=await this.database.adminAuditLog.findUnique({where:{id:auditId}});
        if(rejection?.action==="LEARN_CATEGORY_STATUS_UPDATED_REJECTED"&&rejection.adminId===adminId&&rejection.target===id&&rejection.details===details)
          throw new ConflictException({code:"CONFIGURATION_CHANGED",message:"Learn category changed since review.",auditId});
        throw new ConflictException("Learn category original request or receipt differs");
      }
      throw error;
    }
    const current=await this.database.learnCategory.findUnique({where:{id}});
    if(!current)throw new ServiceUnavailableException("Learn category readback unresolved");
    return {...current,ok:true,auditId,replayed,acceptedKey:input.idempotencyKey};
  }

  private learnOriginalIntentHash(data: LearnArticleCreateData | LearnArticleUpdateData, adminId?: string): string {
    const values = Object.keys(data).filter((key) => key !== "reason" && key !== "idempotencyKey" && !(key === "expectedRevision" && (data as LearnArticleUpdateData).expectedRevision === undefined))
      .sort().map((key) => [key, (data as Record<string, unknown>)[key]]);
    return createHash("sha256").update(JSON.stringify({
      values, reason: data.reason?.trim() ?? null,
      key: data.idempotencyKey ?? null, ...(adminId ? { adminId } : {}),
    })).digest("hex");
  }

  private async existingLearnRejected(eventKey:string,id:string,type:string,intentHash:string,adminId?:string,reason?:string) {
    if(!adminId||!reason)return;
    const auditId=this.id("learn-article-audit:"+adminId,eventKey);
    const prior=await this.database.adminAuditLog.findUnique({where:{id:auditId}});
    if(prior?.action===type+"_REJECTED"){
      if(prior.adminId!==adminId||prior.target!==id||prior.details!==JSON.stringify({reason:reason.trim(),eventKey,intentHash}))throw new ConflictException("Original Learn rejection differs");
      throw new ConflictException({code:"CONFIGURATION_CHANGED",message:"Learn content changed since review or the slug exists.",auditId});
    }
  }

  private async recordLearnRejected(eventKey:string,id:string,type:string,intentHash:string,adminId:string,reason:string,expectedRevision?:number) {
    const auditId=this.id("learn-article-audit:"+adminId,eventKey);
    const guard=expectedRevision===undefined?"1=1":'(SELECT COALESCE(MAX("revision"),0) FROM "LearnArticleRevision" WHERE "articleId"=?)<>?';
    await this.d1.atomicBatch([{sql:`INSERT OR IGNORE INTO "AdminAuditLog" ("id","adminId","action","target","details","createdAt") SELECT ?,?,?,?,?,CURRENT_TIMESTAMP FROM "LearnContent" WHERE "id"=? AND ${guard} AND NOT EXISTS (SELECT 1 FROM "EventOutbox" WHERE "idempotencyKey"=?)`,params:[auditId,adminId,type+"_REJECTED",id,JSON.stringify({reason:reason.trim(),eventKey,intentHash}),id,...(expectedRevision===undefined?[]:[id,expectedRevision]),eventKey]}]);
    await this.existingLearnRejected(eventKey,id,type,intentHash,adminId,reason);
  }

  private async existingLearnIntent(
    eventKey: string, articleId: string, type: string, expectedHash: string,
    adminId?: string, reason?: string,
  ): Promise<boolean> {
    const previous = await this.database.eventOutbox.findUnique({
      where: { idempotencyKey: eventKey },
    });
    if (!previous) return false;
    let payload: Record<string, unknown> | null = null;
    try { payload = JSON.parse(previous.payload); } catch { /* fail closed */ }
    if (previous.aggregateId !== articleId || previous.aggregateType !== "LEARN_ARTICLE" ||
      previous.eventType !== type || payload?.intentHash !== expectedHash) {
      throw new ConflictException("Learn idempotency key belongs to a different original request");
    }
    if (adminId && reason) {
      const auditId = this.id("learn-article-audit:" + adminId, eventKey);
      const audit = await this.database.adminAuditLog.findUnique({ where: { id: auditId } });
      const details = JSON.stringify({ reason: reason.trim(), eventKey, intentHash: expectedHash });
      if (!audit || audit.adminId !== adminId || audit.target !== articleId ||
          audit.action !== type || audit.details !== details)
        throw new ConflictException("Original Learn audit receipt is missing or mismatched");
    }
    return true;
  }

  async createLearn(data: LearnArticleCreateData, adminId?: string) {
    const status = this.learnStatus(data.status);
    const scheduledAt = this.learnDate(data.scheduledAt);
    if (status === "SCHEDULED" && !scheduledAt)
      throw new BadRequestException("Scheduled Learn articles require scheduledAt");
    const articleId = this.id("learn-article", data.slug);
    const eventKey = "learn-article:create:" + (data.idempotencyKey ?? articleId);
    const intentHash = data.idempotencyKey ? this.learnOriginalIntentHash(data, adminId) : null;
    if(intentHash)await this.existingLearnRejected(eventKey,articleId,"LEARN_ARTICLE_CREATED",intentHash,adminId,data.reason);
    if (intentHash && await this.existingLearnIntent(eventKey, articleId, "LEARN_ARTICLE_CREATED", intentHash, adminId, data.reason)) {
      const replay = await this.database.learnArticle.findUnique({
        where: { id: articleId }, include: this.learnInclude(),
      });
      if (!replay) throw new ServiceUnavailableException("Original Learn article no longer exists");
      // A successful replay must return the same durable audit receipt as
      // the original atomic command, not an article id masquerading as one.
      return adminId && data.reason
        ? { ...replay, ok:true,replayed:true,acceptedKey:data.idempotencyKey,auditId: this.id("learn-article-audit:" + adminId, eventKey) }
        : replay;
    }
    const publishedAt = status === "PUBLISHED" ? new Date() : undefined;
    const revisionId = this.id("learn-revision:" + articleId, "1");
    const now = new Date().toISOString();
    const statements = this.learnCreationStatements({
      data, articleId, revisionId, status, scheduledAt, publishedAt, now,
    });
    this.appendLearnEvent(statements, eventKey, articleId, "LEARN_ARTICLE_CREATED",
      { status, slug: data.slug, ...(intentHash ? { intentHash } : {}) });
    const auditId = adminId && data.idempotencyKey && data.reason
      ? this.appendLearnAdminAudit(statements, adminId, articleId, eventKey,
          "LEARN_ARTICLE_CREATED", data.reason, intentHash)
      : null;
    let replayed=false;
    try {
      await this.d1.atomicBatch(statements);
    } catch (error) {
      if (intentHash && await this.existingLearnIntent(eventKey,articleId,"LEARN_ARTICLE_CREATED",intentHash,adminId,data.reason)) replayed=true;
      else {
        if(intentHash&&adminId&&data.reason)await this.recordLearnRejected(eventKey,articleId,"LEARN_ARTICLE_CREATED",intentHash,adminId,data.reason);
        throw error;
      }
    }
    const article = await this.database.learnArticle.findUnique({
      where: { id: articleId }, include: this.learnInclude(),
    });
    if (!article) throw new ServiceUnavailableException("Learn article not materialized");
    return auditId ? { ...article, ok:true,auditId,replayed,acceptedKey:data.idempotencyKey } : article;
  }

  async updateLearn(id: string, data: LearnArticleUpdateData, adminId?: string) {
    const eventKey = "learn-article:update:" + id + ":" +
      (data.idempotencyKey ?? new Date().toISOString());
    const intentHash = data.idempotencyKey ? this.learnOriginalIntentHash(data, adminId) : null;
    if(intentHash)await this.existingLearnRejected(eventKey,id,"LEARN_ARTICLE_UPDATED",intentHash,adminId,data.reason);
    if (intentHash && await this.existingLearnIntent(eventKey, id, "LEARN_ARTICLE_UPDATED", intentHash, adminId, data.reason)) {
      const replay = await this.database.learnArticle.findUnique({
        where: { id }, include: this.learnInclude(),
      });
      if (!replay) throw new ServiceUnavailableException("Original Learn article no longer exists");
      // A successful replay must return the same durable audit receipt as
      // the original atomic command, not an article id masquerading as one.
      return adminId && data.reason
        ? { ...replay, ok:true,replayed:true,acceptedKey:data.idempotencyKey,auditId: this.id("learn-article-audit:" + adminId, eventKey) }
        : replay;
    }
    const current = await this.database.learnArticle.findUnique({ where: { id },include:{revisions:{orderBy:{revision:"desc"},take:1}} });
    if (!current) throw new NotFoundException("Learn article not found");
    if(adminId&&data.expectedRevision===undefined)throw new BadRequestException("Reviewed article revision is required for new updates");
    const expectedRevision=data.expectedRevision??Number(current.revisions?.[0]?.revision??0);
    if(Number(current.revisions?.[0]?.revision??0)!==expectedRevision && intentHash&&adminId&&data.reason)
      await this.recordLearnRejected(eventKey,id,"LEARN_ARTICLE_UPDATED",intentHash,adminId,data.reason,expectedRevision);
    const next = this.resolveLearnUpdate(current, data);
    const now = new Date().toISOString();
    const statements = this.learnUpdateStatements({ id, data, next, now });
    this.appendLearnEvent(statements, eventKey, id, "LEARN_ARTICLE_UPDATED",
      { status: next.status, slug: current.slug, ...(intentHash ? { intentHash } : {}) });
    // The original-key INSERT must run first under BEGIN IMMEDIATE.
    // A concurrent retry fails the unique outbox key before any content,
    // revision or relation mutation; durable readback resolves its result.
    const originalEvent = statements.pop();
    if (!originalEvent) throw new ServiceUnavailableException("Learn event command missing");
    originalEvent.sql='INSERT INTO "EventOutbox" ("id","idempotencyKey","aggregateType","aggregateId","eventType","eventVersion","correlationId","payload","state","availableAt","createdAt","updatedAt") SELECT ?,?,\'LEARN_ARTICLE\',?,?,1,?,?,\'PENDING\',CURRENT_TIMESTAMP,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP FROM "LearnContent" WHERE "id"=? AND (SELECT COALESCE(MAX("revision"),0) FROM "LearnArticleRevision" WHERE "articleId"=?)=? RETURNING "id"';
    originalEvent.params=[...(originalEvent.params??[]),id,id,expectedRevision];
    statements.unshift(originalEvent);
    const auditId = adminId && data.idempotencyKey && data.reason
      ? this.appendLearnAdminAudit(statements, adminId, id, eventKey,
          "LEARN_ARTICLE_UPDATED", data.reason, intentHash)
      : null;
    let replayed=false;
    try {
      const result=await this.d1.atomicGuardedBatch(statements);
      if(result[0]?.results?.length!==1){
        if(intentHash&&await this.existingLearnIntent(eventKey,id,"LEARN_ARTICLE_UPDATED",intentHash,adminId,data.reason))replayed=true;
        else {
          if(intentHash&&adminId&&data.reason)await this.recordLearnRejected(eventKey,id,"LEARN_ARTICLE_UPDATED",intentHash,adminId,data.reason,expectedRevision);
          throw new ConflictException("Learn article revision changed; reconcile original request");
        }
      }
    } catch (error) {
      if(intentHash&&await this.existingLearnIntent(eventKey,id,"LEARN_ARTICLE_UPDATED",intentHash,adminId,data.reason))replayed=true;
      else {
        if(intentHash&&adminId&&data.reason)await this.recordLearnRejected(eventKey,id,"LEARN_ARTICLE_UPDATED",intentHash,adminId,data.reason,expectedRevision);
        throw error;
      }
    }
    const article = await this.database.learnArticle.findUnique({
      where: { id }, include: this.learnInclude(),
    });
    if (!article) throw new ServiceUnavailableException("Learn article not materialized");
    return auditId ? { ...article, ok:true,auditId,replayed,acceptedKey:data.idempotencyKey } : article;
  }

  private resolveLearnUpdate(current: any, data: LearnArticleUpdateData) {
    const status = this.learnStatus(data.status ?? current.status);
    return {
      title: data.title ?? current.title,
      body: data.body ?? current.body,
      summary: data.summary === undefined ? current.summary : data.summary,
      localizations: this.learnUpdateLocalizations(current, data),
      status,
      attachments: this.learnUpdateAttachments(current, data),
      categoryId: data.categoryId === undefined ? current.categoryId : data.categoryId,
      scheduledAt: this.learnUpdateSchedule(current, data, status),
      publishedAt: this.learnUpdatePublishedAt(current, status),
      archivedAt: status === "ARCHIVED" ? (current.archivedAt ?? new Date()) : null,
    };
  }

  private learnUpdateLocalizations(current: any, data: LearnArticleUpdateData) {
    return data.localizations === undefined
      ? current.localizations
      : data.localizations === null ? null : JSON.stringify(data.localizations);
  }

  private learnUpdateAttachments(current: any, data: LearnArticleUpdateData) {
    return data.attachments === undefined ? current.attachments : data.attachments;
  }

  private learnUpdateSchedule(
    current: any,
    data: LearnArticleUpdateData,
    status: string,
  ) {
    const scheduledAt =
      data.scheduledAt === undefined
        ? current.scheduledAt
        : this.learnDate(data.scheduledAt);
    if (status === "SCHEDULED" && !scheduledAt)
      throw new BadRequestException(
        "Scheduled Learn articles require scheduledAt",
      );
    return scheduledAt;
  }

  private learnUpdatePublishedAt(current: any, status: string) {
    return status === "PUBLISHED"
      ? (current.publishedAt ?? new Date())
      : current.publishedAt;
  }

  private learnUpdateStatements(
    input: LearnArticleUpdateContext,
  ): SqliteBridgeBatchStatement[] {
    const { id, data, next, now } = input;
    const statements: SqliteBridgeBatchStatement[] = [
      {
        sql: 'UPDATE "LearnContent" SET "title"=?,"body"=?,"summary"=?,"localizations"=?,"status"=?,"attachments"=?,"categoryId"=?,"scheduledAt"=?,"publishedAt"=?,"archivedAt"=?,"updatedAt"=? WHERE "id"=?',
        params: [
          next.title, next.body, next.summary, next.localizations, next.status,
          this.learnStoredValue(next.attachments), next.categoryId,
          next.scheduledAt?.toISOString() ?? null,
          next.publishedAt?.toISOString() ?? null,
          next.archivedAt?.toISOString() ?? null, now, id,
        ],
      },
      {
        // Revision is allocated under SQLite's BEGIN IMMEDIATE writer lock,
        // avoiding the stale pre-read MAX(revision) race across admins.
        sql: 'INSERT INTO "LearnArticleRevision" ("id","articleId","revision","title","body","summary","localizations","status","attachments","scheduledAt","publishedAt","archivedAt","createdAt") SELECT ?,?,COALESCE((SELECT MAX("revision") FROM "LearnArticleRevision" WHERE "articleId"=?),0)+1,?,?,?,?,?,?,?,?,?,?',
        params: [
          randomUUID(), id, id,
          next.title, next.body, next.summary, next.localizations, next.status,
          this.learnStoredValue(next.attachments),
          next.scheduledAt?.toISOString() ?? null,
          next.publishedAt?.toISOString() ?? null, next.archivedAt?.toISOString() ?? null, now,
        ],
      },
    ];
    if (data.tags !== undefined || data.media !== undefined)
      this.replaceLearnRelations(statements, id, data.tags, data.media);
    return statements;
  }

  async publishLearn(id:string,idempotencyKey?:string,adminId?:string,reason?:string,expectedRevision?:number) {
    if(adminId&&!reason?.trim())throw new BadRequestException("Learn publication requires an audit reason");
    const current=await this.database.learnArticle.findUnique({where:{id},include:{revisions:{orderBy:{revision:"desc"},take:1}}});
    if(!current)throw new NotFoundException("Learn article not found");
    const eventKey="learn-article:publish:"+id+":"+(idempotencyKey??randomUUID());
    const auditId=adminId&&reason?this.id("learn-article-publish-audit:"+adminId,eventKey):null;
    const auditDetails=JSON.stringify({reason:reason?.trim(),eventKey,...(expectedRevision!==undefined?{expectedRevision}:{})});
    const eventPayload=JSON.stringify({status:"PUBLISHED",slug:current.slug,...(adminId?{adminId,reason:reason?.trim()}:{}),...(expectedRevision!==undefined?{expectedRevision}:{})});
    const priorAudit=auditId?await this.database.adminAuditLog.findUnique({where:{id:auditId}}):null;
    const priorEvent=await this.database.eventOutbox.findUnique({where:{idempotencyKey:eventKey}});
    const readback=async(replayed:boolean)=>{
      const article=await this.database.learnArticle.findUnique({where:{id},include:this.learnInclude()});
      if(!article)throw new ServiceUnavailableException("Original Learn publication readback unresolved");
      return auditId?{...article,ok:true,auditId,replayed,acceptedKey:idempotencyKey}:article;
    };
    if(priorAudit?.action==="LEARN_ARTICLE_PUBLISHED_REJECTED"){
      if(priorAudit.adminId!==adminId||priorAudit.target!==id||priorAudit.details!==auditDetails)throw new ConflictException("Learn publication original intent differs");
      throw new ConflictException({code:"CONFIGURATION_CHANGED",message:"Learn article changed since review.",auditId});
    }
    if(priorAudit||priorEvent){
      if(!priorEvent||priorEvent.aggregateId!==id||priorEvent.aggregateType!=="LEARN_ARTICLE"||priorEvent.eventType!=="LEARN_ARTICLE_PUBLISHED"||priorEvent.payload!==eventPayload||
        (auditId&&(!priorAudit||priorAudit.action!=="LEARN_ARTICLE_PUBLISHED"||priorAudit.adminId!==adminId||priorAudit.target!==id||priorAudit.details!==auditDetails)))
        throw new ConflictException("Original Learn publication audit/outbox receipt differs");
      return readback(true);
    }
    if(adminId&&expectedRevision===undefined)throw new BadRequestException("Reviewed article revision is required for new publication");
    const revision=expectedRevision??Number(current.revisions?.[0]?.revision??0);
    const eventId=randomUUID();const now=new Date().toISOString();
    const newEvent='EXISTS (SELECT 1 FROM "EventOutbox" WHERE "id"=? AND "idempotencyKey"=?)';
    const statements:SqliteBridgeBatchStatement[]=[
      {sql:`INSERT OR IGNORE INTO "EventOutbox" ("id","idempotencyKey","aggregateType","aggregateId","eventType","eventVersion","correlationId","payload","state","availableAt","createdAt","updatedAt")
         SELECT ?,?,'LEARN_ARTICLE',?,'LEARN_ARTICLE_PUBLISHED',1,?,?,'PENDING',CURRENT_TIMESTAMP,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP FROM "LearnContent"
         WHERE "id"=? AND (SELECT COALESCE(MAX("revision"),0) FROM "LearnArticleRevision" WHERE "articleId"=?)=?
         AND NOT EXISTS (SELECT 1 FROM "AdminAuditLog" WHERE "id"=?)`,params:[eventId,eventKey,id,eventKey,eventPayload,id,id,revision,auditId]},
      {sql:'UPDATE "LearnContent" SET "status"=\'PUBLISHED\',"publishedAt"=COALESCE("publishedAt",?),"archivedAt"=NULL,"updatedAt"=? WHERE "id"=? AND '+newEvent,params:[now,now,id,eventId,eventKey]},
      {sql:'INSERT INTO "LearnArticleRevision" ("id","articleId","revision","title","body","summary","localizations","status","attachments","scheduledAt","publishedAt","archivedAt") SELECT ?, "id", COALESCE((SELECT MAX("revision") FROM "LearnArticleRevision" WHERE "articleId"=?),0)+1,"title","body","summary","localizations","status","attachments","scheduledAt","publishedAt","archivedAt" FROM "LearnContent" WHERE "id"=? AND '+newEvent,params:[randomUUID(),id,id,eventId,eventKey]},
      {sql:'INSERT INTO "EventOutbox" ("id","idempotencyKey","aggregateType","aggregateId","eventType","eventVersion","correlationId","payload","state","availableAt","createdAt","updatedAt") SELECT ?,?,\'LEARN_ARTICLE\',?,\'LEARN_ARTICLE_UPDATED\',1,?,?,\'PENDING\',CURRENT_TIMESTAMP,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP WHERE '+newEvent,
       params:[randomUUID(),"learn-article:publish-update:"+eventKey,id,eventKey,eventPayload,eventId,eventKey]},
      {sql:'INSERT INTO "LearnContent" ("id","slug","title","body","status") SELECT ?,NULL,NULL,NULL,NULL WHERE NOT EXISTS (SELECT 1 FROM "EventOutbox" WHERE "idempotencyKey"=? AND "aggregateType"=\'LEARN_ARTICLE\' AND "aggregateId"=? AND "eventType"=\'LEARN_ARTICLE_PUBLISHED\' AND "payload"=?)',params:["learn-publish-guard:"+eventId,eventKey,id,eventPayload]},
    ];
    if(auditId)statements.push(
      {sql:'INSERT INTO "AdminAuditLog" ("id","adminId","action","target","details","createdAt") SELECT ?,?,\'LEARN_ARTICLE_PUBLISHED\',?,?,CURRENT_TIMESTAMP WHERE '+newEvent,params:[auditId,adminId!,id,auditDetails,eventId,eventKey]},
      {sql:'INSERT INTO "LearnContent" ("id","slug","title","body","status") SELECT ?,NULL,NULL,NULL,NULL WHERE NOT EXISTS (SELECT 1 FROM "AdminAuditLog" WHERE "id"=? AND "adminId"=? AND "action"=\'LEARN_ARTICLE_PUBLISHED\' AND "target"=? AND "details"=?)',params:["learn-publish-audit-guard:"+eventId,auditId,adminId!,id,auditDetails]}
    );
    let replayed=false;
    try{
      const result=await this.d1.atomicBatch(statements);
      replayed=Number(result[0]?.meta?.changes??0)===0;
    }catch(error){
      if(error instanceof Error&&/NOT NULL constraint failed: LearnContent\.(slug|title|body|status)/i.test(error.message)){
        if(auditId) {
          await this.d1.atomicBatch([{sql:'INSERT OR IGNORE INTO "AdminAuditLog" ("id","adminId","action","target","details","createdAt") SELECT ?,?,?,?,?,CURRENT_TIMESTAMP FROM "LearnContent" WHERE "id"=? AND (SELECT COALESCE(MAX("revision"),0) FROM "LearnArticleRevision" WHERE "articleId"=?)<>? AND NOT EXISTS (SELECT 1 FROM "EventOutbox" WHERE "idempotencyKey"=?)',
           params:[auditId,adminId!,"LEARN_ARTICLE_PUBLISHED_REJECTED",id,auditDetails,id,id,revision,eventKey]}]);
          const rejected=await this.database.adminAuditLog.findUnique({where:{id:auditId}});
          if(rejected?.action==="LEARN_ARTICLE_PUBLISHED_REJECTED"&&rejected.adminId===adminId&&rejected.target===id&&rejected.details===auditDetails)
            throw new ConflictException({code:"CONFIGURATION_CHANGED",message:"Learn article changed since review.",auditId});
        }
        throw new ConflictException("Learn publication original request or receipt differs");
      }
      throw error;
    }
    return readback(replayed);
  }

  private learnCreationStatements(input: {
    data: {
      slug: string;
      title: string;
      body: string;
      summary?: string | null;
      localizations?: unknown;
      attachments?: unknown;
      categoryId?: string | null;
      tags?: string[];
      media?: Array<{ url: string; altText?: string; provider?: string; metadata?: unknown }>;
    };
    articleId: string;
    revisionId: string;
    status: string;
    scheduledAt: Date | undefined;
    publishedAt: Date | undefined;
    now: string;
  }): SqliteBridgeBatchStatement[] {
    const { data, articleId, revisionId, status, scheduledAt, publishedAt, now } = input;
    const sharedContent = [
      data.title,
      data.body,
      data.summary ?? null,
      data.localizations === undefined ? null : JSON.stringify(data.localizations),
      status,
      this.learnStoredValue(data.attachments),
    ];
    const statements: SqliteBridgeBatchStatement[] = [
      {
        sql: `INSERT INTO "LearnContent" ("id", "slug", "title", "body", "summary", "localizations", "status", "attachments", "categoryId", "scheduledAt", "publishedAt", "archivedAt", "createdAt", "updatedAt") VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        params: [articleId, data.slug, ...sharedContent, data.categoryId ?? null, scheduledAt?.toISOString() ?? null, publishedAt?.toISOString() ?? null, status==="ARCHIVED"?now:null, now, now],
      },
      {
        sql: `INSERT INTO "LearnArticleRevision" ("id", "articleId", "revision", "title", "body", "summary", "localizations", "status", "attachments", "scheduledAt", "publishedAt", "archivedAt") VALUES (?, ?, 1, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        params: [revisionId, articleId, ...sharedContent, scheduledAt?.toISOString() ?? null, publishedAt?.toISOString() ?? null, status==="ARCHIVED"?now:null],
      },
    ];
    this.appendLearnRelationStatements({
      statements,
      articleId,
      tags: data.tags,
      media: data.media,
      now,
    });
    return statements;
  }

  private appendLearnAdminAudit(
    statements: SqliteBridgeBatchStatement[],
    adminId: string,
    articleId: string,
    eventKey: string,
    action: "LEARN_ARTICLE_CREATED" | "LEARN_ARTICLE_UPDATED",
    reason: string,
    intentHash: string | null,
  ): string {
    if (statements.length >= 16)
      throw new BadRequestException("Learn command exceeds the atomic SQLite batch limit");
    const auditId = this.id("learn-article-audit:" + adminId, eventKey);
    statements.push({
      sql: 'INSERT INTO "AdminAuditLog" ("id","adminId","action","target","details","createdAt") VALUES (?,?,?,?,?,CURRENT_TIMESTAMP)',
      params: [auditId, adminId, action, articleId,
        JSON.stringify({ reason: reason.trim(), eventKey, intentHash })],
    });
    return auditId;
  }

  private appendLearnEvent(
    statements: SqliteBridgeBatchStatement[],
    eventKey: string,
    articleId: string,
    eventType: string,
    payload: Record<string, unknown>,
  ): void {
    if (statements.length >= 16)
      throw new BadRequestException("Learn article atomic batch exceeds the SQLite statement limit");
    statements.push({
      sql: 'INSERT INTO "EventOutbox" ("id","idempotencyKey","aggregateType","aggregateId","eventType","eventVersion","correlationId","payload","state","availableAt","createdAt","updatedAt") VALUES (?,?,\'LEARN_ARTICLE\',?,?,1,?,?,\'PENDING\',CURRENT_TIMESTAMP,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP)',
      params: [this.id("learn-outbox", eventKey), eventKey, articleId,
        eventType, eventKey, JSON.stringify(payload)],
    });
  }

  private learnStoredValue(value: unknown): string | null {
    if (value === undefined || value === null) return null;
    return typeof value === "string" ? value : JSON.stringify(value);
  }

  private replaceLearnRelations(
    statements: SqliteBridgeBatchStatement[],
    articleId: string,
    tags?: string[],
    media?: Array<{
      url: string;
      altText?: string;
      provider?: string;
      metadata?: unknown;
    }>,
  ): void {
    if (tags !== undefined)
      statements.push({
        sql: 'DELETE FROM "LearnArticleTag" WHERE "articleId"=?',
        params: [articleId],
      });
    if (media !== undefined)
      statements.push({
        sql: 'DELETE FROM "LearnMediaAsset" WHERE "articleId"=?',
        params: [articleId],
      });
    this.appendLearnRelationStatements({
      statements,
      articleId,
      tags,
      media,
      now: new Date().toISOString(),
    });
  }

  private appendLearnRelationStatements(input: {
    statements: SqliteBridgeBatchStatement[];
    articleId: string;
    tags?: string[];
    media?: Array<{ url: string; altText?: string; provider?: string; metadata?: unknown }>;
    now: string;
  }): void {
    const { statements, articleId, now } = input;
    const selectedTags = (input.tags ?? []).map((name) => name.trim()).filter(Boolean);
    const selectedMedia = input.media ?? [];
    // One additional slot is reserved for the domain EventOutbox insert.
    if (statements.length + selectedTags.length * 2 + selectedMedia.length > 15)
      throw new BadRequestException("Learn article relations exceed the atomic SQLite batch limit");
    for (const name of selectedTags) {
      const slug = name.toLowerCase().replace(/\s+/g, "-");
      statements.push({
        sql: `INSERT INTO "LearnTag" ("id", "slug", "name", "updatedAt") VALUES (?, ?, ?, ?) ON CONFLICT("slug") DO UPDATE SET "name" = excluded."name", "updatedAt" = excluded."updatedAt"`,
        params: [this.id("learn-tag", slug), slug, name, now],
      });
      statements.push({
        sql: `INSERT INTO "LearnArticleTag" ("articleId", "tagId") SELECT ?, "id" FROM "LearnTag" WHERE "slug" = ?`,
        params: [articleId, slug],
      });
    }
    selectedMedia.forEach((item, index) => {
      statements.push({
        sql: `INSERT INTO "LearnMediaAsset" ("id", "articleId", "url", "altText", "provider", "metadata") VALUES (?, ?, ?, ?, ?, ?)`,
        params: [this.id(`learn-media:${articleId}`, String(index)), articleId, item.url, item.altText ?? null, item.provider ?? null, this.learnStoredValue(item.metadata)],
      });
    });
  }


}
