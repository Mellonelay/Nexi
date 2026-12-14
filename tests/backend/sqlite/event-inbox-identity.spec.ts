import { ConflictException } from '@nestjs/common';
import { SqliteFinancialCommandGateway } from "../../../backend/src/sqlite/sqlite-financial-command.gateway";
import type { SqliteBridgeService } from "../../../backend/src/sqlite/sqlite-bridge.service";

describe('durable EventInbox identity fencing', () => {
  const command = {
    queue: 'domain-events', messageId: 'message-a', attempts: 1,
    eventType: 'BINARY_POSITION_SETTLED', eventVersion: 1,
    idempotencyKey: 'position-1:settled', correlationId: 'position-1',
    payload: { positionId: 'position-1', state: 'LOSS' },
  };
  const existing = {
    ...command, payload: JSON.stringify(command.payload), state: 'RECEIVED',
  };
  const setup = (rows: Array<Record<string, unknown>>, changes = 0) => {
    const bridge = {
      isEnabled: () => true,
      batch: jest.fn().mockResolvedValue({ results: [{ meta: { changes } }] }),
      select: jest.fn().mockResolvedValue({ results: rows }),
    };
    return { bridge, gateway: new SqliteFinancialCommandGateway(bridge as unknown as SqliteBridgeService) };
  };
  beforeEach(() => { process.env.D1_RUNTIME_ENABLED = 'true'; });
  afterEach(() => { delete process.env.D1_RUNTIME_ENABLED; });

  it('accepts first ingress without a duplicate read', async () => {
    const { gateway, bridge } = setup([], 1);
    await expect(gateway.recordEventInbox(command)).resolves.toEqual({
      messageId: 'message-a', replayed: false, state: 'RECEIVED',
    });
    expect(bridge.select).not.toHaveBeenCalled();
  });

  it('accepts an equivalent redelivery under the canonical idempotency key', async () => {
    const { gateway } = setup([{
      ...existing, messageId: 'message-prior', payload: '{"state":"LOSS","positionId":"position-1"}',
    }]);
    await expect(gateway.recordEventInbox({ ...command, messageId: 'message-retry' })).resolves.toEqual({
      messageId: 'message-prior', replayed: true, state: 'RECEIVED',
    });
  });

  it('rejects payload substitution under a reused queue/idempotency identity', async () => {
    const { gateway } = setup([{ ...existing, payload: JSON.stringify({ positionId: 'position-1', state: 'WIN' }) }]);
    await expect(gateway.recordEventInbox(command)).rejects.toThrow(ConflictException);
  });

  it('rejects ambiguous identity collision involving more than one Inbox row', async () => {
    const { gateway } = setup([existing, { ...existing, messageId: 'message-b' }]);
    await expect(gateway.recordEventInbox(command)).rejects.toThrow(ConflictException);
  });
});
