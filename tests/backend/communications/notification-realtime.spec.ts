import { GUARDS_METADATA, PATH_METADATA } from '@nestjs/common/constants';
import { CommunicationsController } from "../../../backend/src/communications/communications.controller";
import { CommunicationsGateway } from "../../../backend/src/communications/communications.gateway";
import { CommunicationsService } from "../../../backend/src/communications/communications.service";
import { SqliteCommunicationsCommandGateway } from "../../../backend/src/sqlite/sqlite-communications-command.gateway";
import { JwtAuthGuard } from "../../../backend/src/auth/jwt-auth.guard";
import { RolesGuard } from "../../../backend/src/auth/roles.guard";

describe('A19 notification durable realtime closure', () => {
  const previous = process.env.D1_RUNTIME_ENABLED;
  beforeEach(() => { process.env.D1_RUNTIME_ENABLED = 'true'; });
  afterEach(() => {
    if (previous === undefined) delete process.env.D1_RUNTIME_ENABLED;
    else process.env.D1_RUNTIME_ENABLED = previous;
  });

  it('atomically plans D1 notification creation with its EventOutbox record', async () => {
    const bridge: any = { isEnabled: () => true, batch: jest.fn(async () => ({ results: [{ meta: { changes: 1 } }, { meta: { changes: 1 } }] })) };
    const gateway = new SqliteCommunicationsCommandGateway(bridge);
    await gateway.createNotification({
      id: 'notification-1', userId: '11111111-1111-4111-8111-111111111111', type: 'info', title: 'Alert', body: 'Body',
      idempotencyKey: 'notification-send-1', eventType: 'NOTIFICATION_SENT',
    });
    const statements = bridge.batch.mock.calls[0][0];
    expect(statements).toHaveLength(3);
    expect(statements[0].sql).toContain('INSERT OR IGNORE INTO "Notification"');
    expect(statements[1].sql).toContain('INSERT OR IGNORE INTO "EventOutbox"');
    expect(statements[1].params).toEqual(expect.arrayContaining(['notification-send-1', 'NOTIFICATION', 'notification-1', 'NOTIFICATION_SENT']));
    expect(statements[2].sql).toContain('NOT EXISTS');
    expect(statements[2].params).toContain('notification-send-1');
  });

  it('fails closed for a conflicting persisted notification key within SQLite', async () => {
    const bridge: any = {
      isEnabled: () => true,
      batch: jest.fn(async () => {
        throw new Error('NOT NULL constraint failed: Notification.userId');
      }),
    };
    const gateway = new SqliteCommunicationsCommandGateway(bridge);
    await expect(gateway.createNotification({
      id: 'notification-1', userId: 'user-2', type: 'info',
      title: 'Different', body: 'Payload', idempotencyKey: 'notification-send-1',
    })).rejects.toMatchObject({ status: 409 });
  });

  it('publishes durable notification mutations onto the existing communications Redis channel', async () => {
    const notification = { id: 'notification-1', userId: '11111111-1111-4111-8111-111111111111', type: 'info', title: 'Alert', body: 'Body', readAt: null };
    const d1: any = { notification: { findUnique: jest.fn(async () => notification) }, userPreference: { findUnique: jest.fn(async () => null) } };
    const sqliteGateway: any = {
      createNotification: jest.fn(async () => ({ replayed: false })),
      markNotificationRead: jest.fn(async () => true),
    };
    const redis: any = { isAvailable: () => true, publish: jest.fn(async () => 1) };
    const outbox = { recordEvent: jest.fn().mockResolvedValue(undefined) };
    const service = new CommunicationsService(d1, outbox as any, sqliteGateway, redis);

    expect(await service.sendAdminNotification({
      userId: notification.userId, type: 'info', title: 'Alert', body: 'Body', idempotencyKey: 'notification-send-1', reason: 'operator request',
    })).toEqual(notification);
    expect(sqliteGateway.createNotification).toHaveBeenCalledWith(expect.objectContaining({ eventType: 'NOTIFICATION_SENT', idempotencyKey: 'notification-send-1' }));
    expect(redis.publish).toHaveBeenCalledWith('nexi:b8:communications', expect.stringContaining('NOTIFICATION_SENT'));
    const initialPublishes = redis.publish.mock.calls.length;
    sqliteGateway.createNotification.mockResolvedValueOnce({ replayed: true });
    await service.sendAdminNotification({
      userId: notification.userId, type: "info", title: "Alert", body: "Body",
      idempotencyKey: "notification-send-1", reason: "operator request",
    });
    expect(redis.publish).toHaveBeenCalledTimes(initialPublishes);

    // Simulate the separately materialized system notification returned by the DB.
    Object.assign(notification, { type: 'TRANSFER_COMPLETED', title: 'Wallet transfer completed', body: '10 USDT transferred from Funding to Options.' });
    expect(await service.sendSystemNotification({
      userId: notification.userId, type: 'TRANSFER_COMPLETED',
      title: 'Wallet transfer completed', body: '10 USDT transferred from Funding to Options.',
      idempotencyKey: 'event:transfer:123',
    })).toEqual(notification);
    expect(sqliteGateway.createNotification).toHaveBeenCalledWith(expect.objectContaining({ type: 'TRANSFER_COMPLETED', eventType: 'NOTIFICATION_SENT', idempotencyKey: expect.stringMatching(/^notification:system:[a-f0-9-]{36}$/) }));

    await service.markNotificationRead(notification.userId, notification.id);
    expect(redis.publish).toHaveBeenCalledWith('nexi:b8:communications', expect.stringContaining('NOTIFICATION_READ'));
  });

  it('targets communications events to the authenticated user room', () => {
    const emit = jest.fn();
    const gateway = new CommunicationsGateway({} as any, {} as any, { hasPermission: jest.fn() } as any, {} as any, {} as any);
    (gateway as any).server = { to: jest.fn(() => ({ emit })) };
    (gateway as any).broadcast(JSON.stringify({ type: 'NOTIFICATION_SENT', referenceId: 'notification-1', payload: { userId: 'user-1' } }));
    expect((gateway as any).server.to).toHaveBeenCalledWith('user:user-1');
    expect(emit).toHaveBeenCalledWith('communications.event', expect.objectContaining({ event: expect.objectContaining({ type: 'NOTIFICATION_SENT' }) }));
  });

  it('preserves ADMIN-guarded notification send HTTP contract', async () => {
    const service: any = { sendAdminNotification: jest.fn(async () => ({ id: 'notification-1' })) };
    const controller = new CommunicationsController(service);
    await controller.sendAdminNotification({ userId: '11111111-1111-4111-8111-111111111111', type: 'info', title: 'Alert', body: 'Body', idempotencyKey: 'notification-send-1' } as any);
    expect(Reflect.getMetadata(PATH_METADATA, controller.sendAdminNotification)).toBe('admin/notifications');
    expect(Reflect.getMetadata(GUARDS_METADATA, controller.sendAdminNotification)).toEqual(expect.arrayContaining([JwtAuthGuard, RolesGuard]));
  });
});
