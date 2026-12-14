import { SqliteCommunicationsCommandGateway } from "../../../backend/src/sqlite/sqlite-communications-command.gateway";

describe('persistent message conversation D1 command boundary', () => {
  const previous = process.env.D1_RUNTIME_ENABLED;

  it('resolves Admin moderation and records its event in one D1 batch', async () => {
    process.env.D1_RUNTIME_ENABLED = 'true';
    const bridge: any = {
      isEnabled: () => true,
      batch: jest.fn(async () => ({ results: [{ meta: { changes: 1 } }, { meta: { changes: 1 } }, { meta: { changes: 1 } }] })),
    };
    const gateway = new SqliteCommunicationsCommandGateway(bridge);

    const changed = await gateway.resolveMessageModeration({
      id: 'case-1',
      conversationId: 'conversation:user-1:user-2',
      adminId: 'admin-1',
      status: 'RESOLVED',
      resolution: 'reviewed',
      conversationState: 'RESTRICTED',
      idempotencyKey: 'review-1', auditId: 'audit-1', auditDetails: 'request-one',
    });

    expect(changed).toEqual({ replayed: false });
    const statements = bridge.batch.mock.calls[0][0];
    expect(statements).toHaveLength(5);
    expect(statements[0].sql).toContain('INSERT OR IGNORE INTO "EventOutbox"');
    expect(statements[1].sql).toContain('UPDATE "MessageModerationCase"');
    expect(statements[1].sql).toContain('"id"=? AND "idempotencyKey"=?');
    expect(statements[2].sql).toContain('UPDATE "MessageConversation"');
    expect(statements[3].sql).toContain('AdminAuditLog');
    expect(statements[4].sql).toContain('NOT EXISTS');
    expect(statements[0].params).toEqual(expect.arrayContaining([
      'message-moderation:case-1:review-1',
      'case-1',
      'conversation:user-1:user-2',
    ]));
  });
  it('preserves the existing moderation resolution when an update omits one', async () => {
    const bridge: any = {
      isEnabled: () => true,
      batch: jest.fn(async () => ({ results: [{ meta: { changes: 1 } }, { meta: { changes: 1 } }] })),
    };
    const gateway = new SqliteCommunicationsCommandGateway(bridge);

    await gateway.resolveMessageModeration({
      id: 'case-1',
      conversationId: 'conversation:user-1:user-2',
      adminId: 'admin-1',
      status: 'OPEN',
      idempotencyKey: 'review-2', auditId: 'audit-2', auditDetails: 'request-two',
    });

    const [event, update, audit, guard] = bridge.batch.mock.calls[0][0];
    expect(event.sql).toContain('INSERT OR IGNORE INTO "EventOutbox"');
    expect(update.sql).toContain('COALESCE(?, "resolution")');
    expect(update.params).toEqual(expect.arrayContaining([
      'OPEN', null, 'admin-1', 'case-1',
      'conversation:user-1:user-2', 'message-moderation:case-1:review-2',
    ]));
    expect(audit.sql).toContain('AdminAuditLog');
    expect(guard.sql).toContain('NOT EXISTS');
  });

  it('fails closed when the durable moderation key belongs to another request', async () => {
    const bridge: any = {
      isEnabled: () => true,
      batch: jest.fn(async () => {
        throw new Error('NOT NULL constraint failed: MessageModerationCase.conversationId');
      }),
    };
    const gateway = new SqliteCommunicationsCommandGateway(bridge);
    await expect(gateway.resolveMessageModeration({
      id: 'case-1', conversationId: 'conversation:user-1:user-2',
      adminId: 'admin-2', status: 'RESOLVED', idempotencyKey: 'review-1',
      auditId: 'audit-1', auditDetails: 'changed',
    })).rejects.toMatchObject({ status: 409 });
  });

  beforeEach(() => { process.env.D1_RUNTIME_ENABLED = 'true'; });
  afterEach(() => {
    if (previous === undefined) delete process.env.D1_RUNTIME_ENABLED;
    else process.env.D1_RUNTIME_ENABLED = previous;
  });

  it('includes the original Admin message audit and replay guard in the same SQLite batch', async () => {
    const bridge: any = {
      isEnabled: () => true,
      batch: jest.fn(async () => ({ results: [
        {}, { meta: { changes: 1 } }, { meta: { changes: 1 } },
        {}, { meta: { changes: 1 } }, {},
      ] })),
    };
    const gateway = new SqliteCommunicationsCommandGateway(bridge);
    const input = {
      id: 'admin-message-1', conversationId: 'conversation:admin-1:user-1',
      participantAId: 'admin-1', participantBId: 'user-1',
      senderId: 'admin-1', recipientId: 'user-1',
      body: 'Hello', idempotencyKey: 'message:admin-message-1',
      adminAudit: { id: 'audit-1', adminId: 'admin-1', target: 'user-1', details: 'original-reason-and-key' },
    };
    await expect(gateway.sendMessage(input)).resolves.toBe(true);
    const statements = bridge.batch.mock.calls[0][0];
    expect(statements).toHaveLength(6);
    expect(statements[1].sql).toContain('PersistentMessage');
    expect(statements[2].sql).toContain('AdminAuditLog');
    expect(statements[2].sql).toContain('changes()=1');
    expect(statements[4].sql).toContain('EventOutbox');
    expect(statements[5].sql).toContain('NOT EXISTS');
    expect(statements[5].params).toEqual(expect.arrayContaining(['audit-1', 'admin-1', 'user-1', input.adminAudit.details]));
  });

  it('batches conversation, message, timestamp, and EventOutbox in one D1 command', async () => {
    const bridge: any = {
      isEnabled: () => true,
      batch: jest.fn(async () => ({ results: [{}, { meta: { changes: 1 } }, {}, { meta: { changes: 1 } }] })),
    };
    const gateway = new SqliteCommunicationsCommandGateway(bridge);
    const created = await gateway.sendMessage({
      id: 'message-1',
      conversationId: 'conversation:user-1:user-2',
      participantAId: 'user-1',
      participantBId: 'user-2',
      senderId: 'user-2',
      recipientId: 'user-1',
      body: 'Hello',
      idempotencyKey: 'message:message-1',
    });

    expect(created).toBe(true);
    const statements = bridge.batch.mock.calls[0][0];
    expect(statements).toHaveLength(4);
    expect(statements[0].sql).toContain('MessageConversation');
    expect(statements[1].sql).toContain('PersistentMessage');
    expect(statements[1].sql).toContain('MAX("sequence")');
    expect(statements[2].sql).toContain('MessageConversation');
    expect(statements[3].sql).toContain('EventOutbox');
    expect(statements[3].params).toEqual(expect.arrayContaining([
      'message:message-1',
      'PERSISTENT_MESSAGE',
      'message-1',
      'MESSAGE_SENT',
    ]));
  });
});
