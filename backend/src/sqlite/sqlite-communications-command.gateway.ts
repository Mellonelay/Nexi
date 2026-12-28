import { announcementReviewSql, learnCategoryReviewSql, adminContentDate } from "../communications/content-review";
import { BadRequestException, ConflictException, Injectable, Optional, ServiceUnavailableException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { createHash, randomUUID } from "crypto";
import {
  SqliteBridgeBatchStatement,
  SqliteBridgeService,
} from "./sqlite-bridge.service";

type NotificationEvent = {
  aggregateType?: string;
  idempotencyKey: string;
  aggregateId: string;
  eventType: string;
  payload: Record<string, unknown>;
};

type NotificationCommand = {
  id:string; userId:string; type:string; title:string; body:string; eventType?:string;
  idempotencyKey:string; metadata?:Record<string,unknown>; adminId?:string; reason?:string;
};

/** Native SQLite command boundary for communication mutations that publish events. */
@Injectable()
export class SqliteCommunicationsCommandGateway {
  constructor(private readonly bridge: SqliteBridgeService, @Optional() private readonly config: ConfigService = new ConfigService()) {}

  isEnabled(): boolean {
    return this.bridge.isEnabled();
  }

  async ensureConversation(input: {
    id: string;
    participantAId: string;
    participantBId: string;
  }): Promise<void> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    await this.bridge.batch([{
      sql: `INSERT OR IGNORE INTO "MessageConversation" ("id","participantAId","participantBId","state","createdAt","updatedAt") VALUES (?,?,?,'ACTIVE',CURRENT_TIMESTAMP,CURRENT_TIMESTAMP)`,
      params: [input.id, input.participantAId, input.participantBId],
    }]);
  }

  async markMessageRead(userId: string, messageId: string): Promise<boolean> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    const result = await this.bridge.batch([
      {
        sql: `UPDATE "PersistentMessage" SET "readAt"=COALESCE("readAt",CURRENT_TIMESTAMP),"deliveryState"='DELIVERED' WHERE "id"=? AND "recipientId"=?`,
        params: [messageId, userId],
      },
      this.eventOutboxStatement(
        {
          idempotencyKey: `message-read:${messageId}`,
          aggregateType: "PERSISTENT_MESSAGE",
          aggregateId: messageId,
          eventType: "MESSAGE_READ",
          payload: { userId, recipientId: userId, messageId },
        },
        `EXISTS (SELECT 1 FROM "PersistentMessage" WHERE "id"=? AND "recipientId"=?)`,
        [messageId, userId],
      ),
    ]);
    return Number(result.results[0]?.meta?.changes ?? 0) === 1;
  }

  async markNotificationRead(
    userId: string,
    notificationId: string,
    event: NotificationEvent,
  ): Promise<boolean> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    const statements: SqliteBridgeBatchStatement[] = [
      {
        sql: `UPDATE "Notification" SET "readAt"=COALESCE("readAt",CURRENT_TIMESTAMP) WHERE "id"=? AND "userId"=?`,
        params: [notificationId, userId],
      },
      this.eventOutboxStatement(event, `EXISTS (SELECT 1 FROM "Notification" WHERE "id"=? AND "userId"=?)`, [notificationId, userId]),
    ];
    const result = await this.bridge.batch(statements);
    return Number(result.results[0]?.meta?.changes ?? 0) === 1;
  }

  /** One IMMEDIATE transaction updates the complete authenticated inbox and
   * records the invalidation event only when unread rows were changed. */
  async markAllNotificationsRead(userId: string, event: NotificationEvent): Promise<number> {
    if (!this.isEnabled()) throw new ServiceUnavailableException("SQLite communications runtime is unavailable");
    const result = await this.bridge.batch([
      {
        sql: `UPDATE "Notification" SET "readAt"=CURRENT_TIMESTAMP WHERE "userId"=? AND "readAt" IS NULL`,
        params: [userId],
      },
      this.eventOutboxStatement(event, "changes()>0", [], true),
    ]);
    const markedCount = result.results[0]?.meta?.changes;
    const eventCount = result.results[1]?.meta?.changes;
    if (!result.results[0]?.success || !result.results[1]?.success ||
        typeof markedCount !== "number" || !Number.isSafeInteger(markedCount) || markedCount < 0 ||
        eventCount !== (markedCount > 0 ? 1 : 0))
      throw new ServiceUnavailableException("Notification read receipt is unavailable");
    return markedCount;
  }

  /** Admin sends own a durable audit receipt, including definite recipient rejection.
   * Recipient admission, notification, and projection are serialized by the existing IMMEDIATE bridge.
   * A retained original receipt is reconciled before any mutable recipient check.
   */
  private async createAdminNotification(input: NotificationCommand & {adminId:string}): Promise<{replayed:boolean;auditId:string}> {
    if (!input.adminId || !input.reason?.trim() || !input.idempotencyKey?.trim())
      throw new BadRequestException("Admin notification requires actor, reason and original key");
    const metadata = input.metadata ? JSON.stringify(input.metadata) : null;
    const eventType = input.eventType ?? "NOTIFICATION_CREATED";
    const eventPayload = JSON.stringify({userId:input.userId,type:input.type});
    // Preserve the existing accepted audit detail format for historical receipts.
    const evidence = {reason:input.reason.trim(),idempotencyKey:input.idempotencyKey,userId:input.userId,type:input.type};
    const acceptedDetails = JSON.stringify(evidence);
    const rejectedDetails = JSON.stringify({...evidence,
      requestHash:createHash("sha256").update(JSON.stringify([input.title,input.body,metadata,eventType])).digest("hex")});
    const guard = `NOT EXISTS (SELECT 1 FROM "AdminAuditLog" WHERE "id"=?)
      AND NOT EXISTS (SELECT 1 FROM "Notification" WHERE "id"=?)
      AND NOT EXISTS (SELECT 1 FROM "EventOutbox" WHERE "idempotencyKey"=?)`;
    const guardParams = [input.id,input.id,input.idempotencyKey];
    const result = await this.bridge.batch([
      {
        sql:`INSERT INTO "Notification" ("id","userId","type","title","body","metadata","createdAt")
          SELECT ?,?,?,?,?,?,CURRENT_TIMESTAMP WHERE ${guard} AND EXISTS (SELECT 1 FROM "User" WHERE "id"=?)`,
        params:[input.id,input.userId,input.type,input.title,input.body,metadata,...guardParams,input.userId],
      },
      {
        sql:`INSERT INTO "AdminAuditLog" ("id","adminId","action","target","details","createdAt")
          SELECT ?,?,'ADMIN_NOTIFICATION_SENT',?,?,CURRENT_TIMESTAMP WHERE changes()=1`,
        params:[input.id,input.adminId,input.id,acceptedDetails],
      },
      this.eventOutboxStatement({idempotencyKey:input.idempotencyKey,aggregateId:input.id,eventType,
        payload:{userId:input.userId,type:input.type}}, "changes()=1", [], true),
      {
        sql:`INSERT INTO "AdminAuditLog" ("id","adminId","action","target","details","createdAt")
          SELECT ?,?,'ADMIN_NOTIFICATION_REJECTED',?,?,CURRENT_TIMESTAMP
          WHERE ${guard} AND NOT EXISTS (SELECT 1 FROM "User" WHERE "id"=?)`,
        params:[input.id,input.adminId,input.id,rejectedDetails,...guardParams,input.userId],
      },
      {
        sql:`SELECT a."id" AS "auditId",a."adminId",a."action",a."target",a."details",
          n."id" AS "notificationId",n."userId",n."type",n."title",n."body",n."metadata",
          o."idempotencyKey" AS "outboxKey",o."aggregateType",o."aggregateId",o."eventType",o."payload"
          FROM "AdminAuditLog" a LEFT JOIN "Notification" n ON n."id"=a."id"
          LEFT JOIN "EventOutbox" o ON o."idempotencyKey"=? WHERE a."id"=?`,
        params:[input.idempotencyKey,input.id],
      },
    ]);
    const row = result.results[4]?.results?.[0] as Record<string,unknown> | undefined;
    const changed = result.results[0]?.meta?.changes;
    if (!row || (changed !== 0 && changed !== 1))
      throw new ConflictException("Original notification receipt requires reconciliation");
    if (row.auditId !== input.id || row.adminId !== input.adminId || row.target !== input.id)
      throw new ConflictException("Notification original key belongs to another request");
    if (row.action === "ADMIN_NOTIFICATION_REJECTED") {
      if (row.details !== rejectedDetails || row.notificationId !== null || row.outboxKey !== null)
        throw new ConflictException("Original notification rejection receipt differs");
      throw new ConflictException({code:"NOTIFICATION_RECIPIENT_UNAVAILABLE",
        message:"Recipient does not exist. No notification was sent.",auditId:input.id});
    }
    if (row.action !== "ADMIN_NOTIFICATION_SENT" || row.details !== acceptedDetails ||
        row.notificationId !== input.id || row.userId !== input.userId || row.type !== input.type ||
        row.title !== input.title || row.body !== input.body || String(row.metadata ?? "") !== (metadata ?? "") ||
        row.outboxKey !== input.idempotencyKey || row.aggregateType !== "NOTIFICATION" ||
        row.aggregateId !== input.id || row.eventType !== eventType || row.payload !== eventPayload)
      throw new ConflictException("Original notification receipt does not match");
    return {replayed:changed===0,auditId:input.id};
  }

  async createNotification(input: NotificationCommand): Promise<{ replayed: boolean; auditId?:string }> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    if (input.adminId !== undefined) return this.createAdminNotification({...input,adminId:input.adminId});
    const metadata = input.metadata ? JSON.stringify(input.metadata) : null;
    const eventType = input.eventType ?? "NOTIFICATION_CREATED";
    const eventPayload = JSON.stringify({ userId: input.userId, type: input.type });
    const originalOutbox = this.eventOutboxStatement({
      idempotencyKey: input.idempotencyKey,
      aggregateId: input.id,
      eventType,
      payload: { userId: input.userId, type: input.type },
    });
    const statements: SqliteBridgeBatchStatement[] = [
      {
        sql: 'INSERT OR IGNORE INTO "Notification" ("id","userId","type","title","body","metadata","createdAt") VALUES (?,?,?,?,?,?,CURRENT_TIMESTAMP)',
        params: [input.id, input.userId, input.type, input.title, input.body, metadata],
      },
      originalOutbox,
    ];
    statements.push({
        // Both materialized notification and canonical outbox must match the
        // original key. Fail in the transaction, not after committing an event.
        sql: 'INSERT INTO "Notification" ("id","userId","type","title","body") SELECT ?,NULL,NULL,NULL,NULL WHERE NOT EXISTS (SELECT 1 FROM "Notification" WHERE "id"=? AND "userId"=? AND "type"=? AND "title"=? AND "body"=? AND COALESCE("metadata",\'\')=COALESCE(?,\'\')) OR NOT EXISTS (SELECT 1 FROM "EventOutbox" WHERE "idempotencyKey"=? AND "aggregateType"=\'NOTIFICATION\' AND "aggregateId"=? AND "eventType"=? AND "payload"=?)',
        params: ["notification-intent-guard:" + randomUUID(),
          input.id, input.userId, input.type, input.title, input.body, metadata,
          input.idempotencyKey, input.id, eventType, eventPayload],
      });
    try {
      const result = await this.bridge.batch(statements);
      const changed = result.results[0]?.meta?.changes;
      if (typeof changed !== "number")
        throw new ConflictException("Notification persistence result is unavailable");
      return { replayed: changed === 0 };
    } catch (error) {
      if (error instanceof Error &&
          /NOT NULL constraint failed: Notification\.(userId|type|title|body)/i.test(error.message)) {
        throw new ConflictException("Notification idempotency key belongs to another request");
      }
      throw error;
    }
  }

  async resolveMessageModeration(input: {
    id: string;
    conversationId: string;
    adminId: string;
    status: "OPEN" | "RESOLVED";
    reason?: string;
    resolution?: string;
    conversationState?: "ACTIVE" | "RESTRICTED";
    idempotencyKey: string;
    auditId: string;
    auditDetails: string;
  }): Promise<{ replayed: boolean }> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    const eventKey = "message-moderation:" + input.id + ":" + input.idempotencyKey;
    const eventId = randomUUID();
    const payload = JSON.stringify({
      status: input.status,
      conversationId: input.conversationId,
      reviewedById: input.adminId,
      conversationState: input.conversationState ?? null,
      resolution: input.resolution ?? null,
    });
    // A fresh event ID gates the state update. Replayed requests never reapply it.
    const original = 'EXISTS (SELECT 1 FROM "EventOutbox" WHERE "id"=? AND "idempotencyKey"=?)';
    const statements: SqliteBridgeBatchStatement[] = [
      {
        sql: 'INSERT OR IGNORE INTO "EventOutbox" ("id","idempotencyKey","aggregateType","aggregateId","eventType","eventVersion","correlationId","payload","state","availableAt","createdAt","updatedAt") SELECT ?,?,\'MESSAGE_MODERATION\',?,\'MESSAGE_MODERATION_RESOLVED\',1,?,?,\'PENDING\',CURRENT_TIMESTAMP,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP WHERE ?=1 AND EXISTS (SELECT 1 FROM "MessageModerationCase" WHERE "id"=? AND "conversationId"=?)',
        params: [eventId, eventKey, input.id, eventKey, payload, input.reason?.trim() ? 1 : 0, input.id, input.conversationId],
      },
      {
        sql: 'UPDATE "MessageModerationCase" SET "status"=?,"resolution"=COALESCE(?, "resolution"),"reviewedById"=?,"updatedAt"=CURRENT_TIMESTAMP WHERE "id"=? AND "conversationId"=? AND ' + original,
        params: [input.status, input.resolution ?? null, input.adminId, input.id,
          input.conversationId, eventId, eventKey],
      },
    ];
    if (input.conversationState) {
      statements.push({
        sql: 'UPDATE "MessageConversation" SET "state"=?,"updatedAt"=CURRENT_TIMESTAMP WHERE "id"=? AND ' + original,
        params: [input.conversationState, input.conversationId, eventId, eventKey],
      });
    }
    statements.push({
      sql: 'INSERT OR IGNORE INTO "AdminAuditLog" ("id","adminId","action","target","details","createdAt") SELECT ?,?,\'MESSAGE_MODERATION_RESOLVED\',?,?,CURRENT_TIMESTAMP WHERE ' + original,
      params: [input.auditId, input.adminId, input.id, input.auditDetails, eventId, eventKey],
    });
    // A conflicting key, missing original event, or missing/mismatched
    // persisted audit aborts inside the same SQLite BEGIN IMMEDIATE batch.
    statements.push({
      sql: 'INSERT INTO "MessageModerationCase" ("id","conversationId","reporterId","reason") SELECT ?,NULL,NULL,NULL WHERE NOT EXISTS (SELECT 1 FROM "EventOutbox" WHERE "idempotencyKey"=? AND "aggregateType"=\'MESSAGE_MODERATION\' AND "aggregateId"=? AND "eventType"=\'MESSAGE_MODERATION_RESOLVED\' AND "payload"=?) OR NOT EXISTS (SELECT 1 FROM "AdminAuditLog" WHERE "id"=? AND "adminId"=? AND "action"=\'MESSAGE_MODERATION_RESOLVED\' AND "target"=? AND "details"=?)',
      params: ["moderation-intent-guard:" + eventId, eventKey, input.id, payload,
        input.auditId, input.adminId, input.id, input.auditDetails],
    });
    try {
      const batch = await this.bridge.batch(statements);
      const changes = batch.results[0]?.meta?.changes;
      if (typeof changes !== "number")
        throw new ConflictException("Moderation event persistence result is unavailable");
      return { replayed: changes === 0 };
    } catch (error) {
      if (error instanceof Error &&
          /NOT NULL constraint failed: MessageModerationCase\.(conversationId|reporterId|reason)/i.test(error.message)) {
        throw new ConflictException("Moderation key belongs to a different original request");
      }
      throw error;
    }
  }

  async sendMessage(input: {
    id: string;
    conversationId: string;
    participantAId: string;
    participantBId: string;
    senderId: string;
    recipientId: string;
    body: string;
    attachments?: unknown;
    idempotencyKey: string;
    adminAudit?: { id: string; adminId: string; target: string; details: string };
  }): Promise<boolean> {
    if (!this.isEnabled()) throw new Error("D1 runtime is disabled");
    const statements: SqliteBridgeBatchStatement[] = [
      {
        sql: `INSERT OR IGNORE INTO "MessageConversation" ("id","participantAId","participantBId","state","createdAt","updatedAt") VALUES (?,?,?,'ACTIVE',CURRENT_TIMESTAMP,CURRENT_TIMESTAMP)`,
        params: [input.conversationId, input.participantAId, input.participantBId],
      },
      {
        sql: `INSERT OR IGNORE INTO "PersistentMessage" ("id","conversationId","senderId","recipientId","body","deliveryState","sequence","readAt","attachments","createdAt")
          SELECT ?,?,?,?,?, 'SENT',
            COALESCE((SELECT MAX("sequence") FROM "PersistentMessage" WHERE "conversationId"=?),0)+1,
            NULL,?,CURRENT_TIMESTAMP
          WHERE EXISTS (SELECT 1 FROM "MessageConversation" WHERE "id"=? AND "state"='ACTIVE')`,
        params: [
          input.id,
          input.conversationId,
          input.senderId,
          input.recipientId,
          input.body,
          input.conversationId,
          input.attachments === undefined ? null : JSON.stringify(input.attachments),
          input.conversationId,
        ],
      },
      {
        sql: `UPDATE "MessageConversation" SET "updatedAt"=CURRENT_TIMESTAMP WHERE "id"=? AND EXISTS (SELECT 1 FROM "PersistentMessage" WHERE "id"=?)`,
        params: [input.conversationId, input.id],
      },
      this.eventOutboxStatement(
        {
          idempotencyKey: input.idempotencyKey,
          aggregateType: "PERSISTENT_MESSAGE",
          aggregateId: input.id,
          eventType: "MESSAGE_SENT",
          payload: {
            conversationId: input.conversationId,
            senderId: input.senderId,
            recipientId: input.recipientId,
          },
        },
        `EXISTS (SELECT 1 FROM "PersistentMessage" WHERE "id"=?)`,
        [input.id],
      ),
    ];
    if (input.adminAudit) {
      const audit = input.adminAudit;
      // The immediately preceding message INSERT must have created a fresh
      // row; a retry cannot manufacture an audit for an older message.
      statements.splice(2, 0, {
        sql: 'INSERT OR IGNORE INTO "AdminAuditLog" ("id","adminId","action","target","details","createdAt") SELECT ?,?,\'ADMIN_MESSAGE_SENT\',?,?,CURRENT_TIMESTAMP WHERE changes()=1',
        params: [audit.id, audit.adminId, audit.target, audit.details],
      });
      statements.push({
        sql: 'INSERT INTO "PersistentMessage" ("id","senderId","recipientId","body") SELECT ?,NULL,NULL,NULL WHERE NOT EXISTS (SELECT 1 FROM "AdminAuditLog" WHERE "id"=? AND "adminId"=? AND "action"=\'ADMIN_MESSAGE_SENT\' AND "target"=? AND "details"=?)',
        params: ["admin-message-audit-guard:" + input.id, audit.id, audit.adminId, audit.target, audit.details],
      });
    }
    let result;
    try {
      result = await this.bridge.batch(statements);
    } catch (error) {
      if (input.adminAudit && error instanceof Error &&
          /NOT NULL constraint failed: PersistentMessage\.(senderId|recipientId|body)/i.test(error.message))
        throw new ConflictException("Original Admin message audit receipt is missing or mismatched");
      throw error;
    }
    return Number(result.results[1]?.meta?.changes ?? 0) === 1
      || Number(result.results[input.adminAudit ? 4 : 3]?.meta?.changes ?? 0) === 1;
  }

  /** One SQLite BEGIN IMMEDIATE transaction owns original intent and outbox. */
  async mutateAnnouncementAtomic(input: {
    id: string; key: string; intentHash: string; mode: "create" | "update";
    values: Record<string, string | number | null>;
    published?: boolean;
    expectedConfiguration?: string;
    auditId: string;
    adminId: string;
    reason?: string;
  }): Promise<boolean> {
    if (!this.isEnabled()) throw new Error("SQLite communications gateway disabled");
    const eventKey = input.mode === "create" ? "announcement:" + input.id
      : "announcement:" + input.id + ":" + input.key;
    const eventId = randomUUID();
    const auditAction = input.mode === "create" ? "ANNOUNCEMENT_CREATED" : "ANNOUNCEMENT_MUTATED";
    const auditDetails = JSON.stringify({reason:input.reason??null,idempotencyKey:input.key,intentHash:input.intentHash});
    const rejected = (await this.bridge.select<Record<string,unknown>>('SELECT "id","adminId","action","target","details" FROM "AdminAuditLog" WHERE "id"=? LIMIT 1',[input.auditId])).results[0];
    if (rejected?.action===auditAction+"_REJECTED") {
      if(rejected.adminId!==input.adminId||rejected.target!==input.id||rejected.details!==auditDetails)throw new ConflictException("Announcement original intent differs");
      throw new ConflictException({code:"CONFIGURATION_CHANGED",message:"Announcement changed since review.",auditId:input.auditId});
    }
    const prior=(await this.bridge.select<{id:string}>('SELECT "id" FROM "EventOutbox" WHERE "idempotencyKey"=?',[eventKey])).results[0];
    if(!prior) {
      if(!input.reason?.trim())throw new BadRequestException("An audit reason is required for a new announcement decision");
      if(input.mode==="update"&&!input.expectedConfiguration)throw new BadRequestException("Reviewed announcement configuration is required for new updates");
      if(input.mode==="create" || input.expectedConfiguration) {
        const current=input.mode==="update"?(await this.bridge.select<Record<string,unknown>>(`SELECT *,${announcementReviewSql} AS "reviewedConfiguration" FROM "Announcement" WHERE "id"=?`,[input.id])).results[0]:null;
        if(input.mode==="create"||current?.reviewedConfiguration===input.expectedConfiguration) {
          const merged={...current,...input.values};
          const start=adminContentDate(merged.startsAt),end=adminContentDate(merged.endsAt);
          if(start&&end&&Date.parse(end)<=Date.parse(start))throw new BadRequestException("Announcement end must be after start");
        }
      }
    }
    const eventType = "ANNOUNCEMENT_CREATED";
    const payload = JSON.stringify({ published: input.published, intentHash: input.intentHash });
    const columns = Object.keys(input.values);
    const permittedColumns = new Set([
      "title", "body", "targeting", "localizations", "published", "pinned",
      "pinOrder", "startsAt", "endsAt",
    ]);
    if (columns.some((column) => !permittedColumns.has(column))) {
      throw new Error("ANNOUNCEMENT_COLUMN_NOT_ALLOWED");
    }
    const insertPrefix =
      'INSERT OR IGNORE INTO "EventOutbox" ("id","idempotencyKey","aggregateType","aggregateId","eventType","eventVersion","correlationId","payload","state","availableAt","createdAt","updatedAt") ';
    // Evaluate publication transitions against the SQLite row locked by the same
    // BEGIN IMMEDIATE transaction, not a potentially stale Prisma pre-read.
    const desiredPublished = input.values.published ?? null;
    const event: SqliteBridgeBatchStatement = input.mode === "create" ? {
      sql: insertPrefix +
        'SELECT ?,?,\'ANNOUNCEMENT\',?,?,1,?,?,\'PENDING\',CURRENT_TIMESTAMP,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP WHERE changes()=1',
      params: [eventId, eventKey, input.id, eventType, eventKey, payload],
    } : {
      sql: insertPrefix +
        'SELECT ?,?,\'ANNOUNCEMENT\',?,' +
        'CASE WHEN ? IS NOT NULL AND "published"=0 AND ?=1 THEN \'ANNOUNCEMENT_PUBLISHED\' ' +
        'WHEN ? IS NOT NULL AND "published"=1 AND ?=0 THEN \'ANNOUNCEMENT_UNPUBLISHED\' ' +
        'ELSE \'ANNOUNCEMENT_UPDATED\' END,1,?,' +
        'json_object(\'published\',json(CASE WHEN COALESCE(?,"published")<>0 THEN \'true\' ELSE \'false\' END),\'intentHash\',?),\'PENDING\',CURRENT_TIMESTAMP,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP ' +
        'FROM "Announcement" WHERE "id"=? AND ' + announcementReviewSql + '=? AND NOT EXISTS (SELECT 1 FROM "AdminAuditLog" WHERE "id"=?)',
      params: [
        eventId, eventKey, input.id, desiredPublished, desiredPublished,
        desiredPublished, desiredPublished, eventKey, desiredPublished,
        input.intentHash, input.id, input.expectedConfiguration ?? null, input.auditId,
      ],
    };
    const statements: SqliteBridgeBatchStatement[] = [];
    if (input.mode === "create") {
      statements.push({
        sql: 'INSERT OR IGNORE INTO "Announcement" ("id",' +
          columns.map(c => '"' + c + '"').join(",") +
          ',"createdAt","updatedAt") VALUES (?,' +
          columns.map(() => "?").join(",") + ',CURRENT_TIMESTAMP,CURRENT_TIMESTAMP)',
        params: [input.id, ...columns.map(c => input.values[c])],
      }, event);
    } else {
      statements.push(event, {
        sql: 'UPDATE "Announcement" SET ' +
          columns.map(c => '"' + c + '"=?').concat(['"updatedAt"=CURRENT_TIMESTAMP']).join(",") +
          ' WHERE "id"=? AND EXISTS (SELECT 1 FROM "EventOutbox" WHERE "id"=? AND "idempotencyKey"=? AND json_valid("payload") AND json_extract("payload",\'$.intentHash\')=?)',
        params: [...columns.map(c => input.values[c]), input.id, eventId, eventKey, input.intentHash],
      });
    }
    // Only a newly recorded event may create the corresponding audit receipt.
    // A legacy event without a matching audit fails closed on replay.
    statements.push({
      sql: 'INSERT OR IGNORE INTO "AdminAuditLog" ("id","adminId","action","target","details","createdAt") ' +
        'SELECT ?,?,?,?,?,CURRENT_TIMESTAMP WHERE EXISTS (SELECT 1 FROM "EventOutbox" WHERE "id"=? AND "idempotencyKey"=? AND "aggregateId"=?)',
      params: [input.auditId, input.adminId, auditAction, input.id, auditDetails,
        eventId, eventKey, input.id],
    });
    // A mismatched original request, absent audit receipt or missing target
    // fails in the same transaction as the outbox and content write.
    statements.push({
      sql: 'INSERT INTO "Announcement" ("id","title","body") SELECT ?,NULL,NULL WHERE NOT EXISTS ' +
        '(SELECT 1 FROM "EventOutbox" WHERE "idempotencyKey"=? AND "aggregateType"=\'ANNOUNCEMENT\' ' +
        'AND "aggregateId"=? AND json_valid("payload") AND json_extract("payload",\'$.intentHash\')=?' +
        (input.mode === "create" ? ' AND "eventType"=\'ANNOUNCEMENT_CREATED\'' : '') + ')' +
        ' OR NOT EXISTS (SELECT 1 FROM "AdminAuditLog" WHERE "id"=? AND "adminId"=? AND "action"=? AND "target"=? AND "details"=?)',
      params: ['announcement-intent-guard:' + eventId, eventKey, input.id, input.intentHash,
        input.auditId, input.adminId, auditAction, input.id, auditDetails],
    });
    try {
      const result=await this.bridge.batch(statements);
      return Number(result.results[input.mode==="create"?1:0]?.meta?.changes??0)===0;
    } catch (error) {
      if (error instanceof Error && /NOT NULL constraint failed: Announcement\.(title|body)/i.test(error.message)) {
        if(input.mode==="update" && input.expectedConfiguration) {
          await this.bridge.batch([{sql:`INSERT OR IGNORE INTO "AdminAuditLog" ("id","adminId","action","target","details","createdAt")
            SELECT ?,?,?,?,?,CURRENT_TIMESTAMP FROM "Announcement" WHERE "id"=? AND ${announcementReviewSql}<>? AND NOT EXISTS (SELECT 1 FROM "EventOutbox" WHERE "idempotencyKey"=?)`,
            params:[input.auditId,input.adminId,auditAction+"_REJECTED",input.id,auditDetails,input.id,input.expectedConfiguration,eventKey]}]);
          const receipt=(await this.bridge.select<Record<string,unknown>>('SELECT "id","adminId","action","target","details" FROM "AdminAuditLog" WHERE "id"=? LIMIT 1',[input.auditId])).results[0];
          if(receipt?.adminId===input.adminId&&receipt.action===auditAction+"_REJECTED"&&receipt.target===input.id&&receipt.details===auditDetails)
            throw new ConflictException({code:"CONFIGURATION_CHANGED",message:"Announcement changed since review.",auditId:input.auditId});
        }
        throw new ConflictException("Announcement original request intent does not match");
      }
      throw error;
    }
  }

  async listAdminLearnCategories() {
    const rows=await this.bridge.select<Record<string,unknown>>(
      `SELECT *,${learnCategoryReviewSql} AS "reviewedConfiguration" FROM "LearnCategory" ORDER BY "sortOrder","name"`,[]);
    return rows.results.map(row=>({...row,createdAt:adminContentDate(row.createdAt),updatedAt:adminContentDate(row.updatedAt)}));
  }

  private eventOutboxStatement(
    event: NotificationEvent,
    condition?: string,
    conditionParams: SqliteBridgeBatchStatement["params"] = [],
    strict = false,
  ): SqliteBridgeBatchStatement {
    const values = `?,?,?,?,?,?,?,?`;
    const insert = strict ? "INSERT" : "INSERT OR IGNORE";
    return {
      sql: condition
        ? `${insert} INTO "EventOutbox" ("id","idempotencyKey","aggregateType","aggregateId","eventType","eventVersion","correlationId","payload","state","availableAt","createdAt","updatedAt") SELECT ${values},'PENDING',CURRENT_TIMESTAMP,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP WHERE ${condition}`
        : `${insert} INTO "EventOutbox" ("id","idempotencyKey","aggregateType","aggregateId","eventType","eventVersion","correlationId","payload","state","availableAt","createdAt","updatedAt") VALUES (${values},'PENDING',CURRENT_TIMESTAMP,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP)`,
      params: [
        randomUUID(),
        event.idempotencyKey,
        event.aggregateType ?? "NOTIFICATION",
        event.aggregateId,
        event.eventType,
        1,
        event.idempotencyKey,
        JSON.stringify(event.payload),
        ...conditionParams,
      ],
    };
  }
}
