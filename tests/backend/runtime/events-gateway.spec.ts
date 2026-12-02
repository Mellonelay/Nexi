import { EventsGateway } from "../../../backend/src/events/events.gateway";

const futureExpiry = () => Math.floor(Date.now() / 1000) + 900;
const createGateway = (redisAvailable = true, verifyAsync = jest.fn(), validate = jest.fn()) => {
  let securityHandler: ((event: { type: string; sessionId?: string; userId?: string; surface?: string }) => void) | undefined;
  const unsubscribe = jest.fn();
  const gateway = new EventsGateway(
    { isAvailable: jest.fn().mockReturnValue(redisAvailable) } as any,
    { verifyAsync } as any,
    { touchUserLastActive: jest.fn().mockResolvedValue(undefined) } as any,
    { validate } as any,
    { on: jest.fn().mockImplementation((handler) => { securityHandler = handler; return unsubscribe; }) } as any,
  );
  return { gateway, verifyAsync, validate, getSecurityHandler: () => securityHandler, unsubscribe };
};

describe('EventsGateway Admin socket authentication and Redis outage handling', () => {
  it('does not publish system metrics while Redis is unavailable', () => {
    const emit = jest.fn();
    const to = jest.fn().mockReturnValue({ emit });
    const { gateway } = createGateway(false);
    (gateway as any).server = { to };
    (gateway as any).connectedClients.set('socket-1', 'user-1');

    (gateway as any).broadcastSystemMetrics();
    expect(to).not.toHaveBeenCalled();
    expect(emit).not.toHaveBeenCalled();
  });

  it('publishes system metrics when Redis is available', () => {
    const emit = jest.fn();
    const to = jest.fn().mockReturnValue({ emit });
    const { gateway } = createGateway();
    (gateway as any).server = { to };
    (gateway as any).connectedClients.set('socket-1', 'user-1');

    (gateway as any).broadcastSystemMetrics();
    expect(to).toHaveBeenCalledWith('admin_room');
    expect(emit).toHaveBeenCalledWith('systemMetrics', expect.objectContaining({ onlineUsers: 1, totalConnections: 1 }));
  });

  it('rejects unauthenticated Admin room joins', async () => {
    const emit = jest.fn();
    const { gateway } = createGateway();
    const client = { handshake: { auth: {} }, emit, join: jest.fn(), data: {} } as any;

    await expect(gateway.handleJoinAdmin(client)).resolves.toEqual({ ok: false });
    expect(client.join).not.toHaveBeenCalled();
    expect(emit).toHaveBeenCalledWith('error', { message: 'Admin authentication is required' });
  });

  it('requires a durable, validated Admin session before joining an Admin room', async () => {
    const validate = jest.fn().mockResolvedValue({ userId: 'admin-1', role: 'ADMIN', surface: 'ADMIN', sessionId: 'session-1' });
    const verifyAsync = jest.fn().mockResolvedValue({ sub: 'admin-1', role: 'ADMIN', surface: 'ADMIN', sid: 'session-1', exp: futureExpiry() });
    const { gateway } = createGateway(false, verifyAsync, validate);
    const client = { handshake: { auth: { token: 'admin-token' } }, emit: jest.fn(), join: jest.fn(), disconnect: jest.fn(), data: {} } as any;

    await expect(gateway.handleJoinAdmin(client)).resolves.toEqual({ ok: true });
    expect(validate).toHaveBeenCalledWith(expect.objectContaining({ sid: 'session-1' }));
    expect(client.join).toHaveBeenCalledWith('admin_room');
    expect(client.join).toHaveBeenCalledWith('auth-session:session-1');
    expect(client.join).toHaveBeenCalledWith('auth-user:ADMIN:admin-1');
    expect(client.data.authenticatedUser).toEqual(expect.objectContaining({ userId: 'admin-1', surface: 'ADMIN' }));
    gateway.handleDisconnect(client);
  });

  it('rejects a cryptographically valid token when the durable session is revoked', async () => {
    const validate = jest.fn().mockRejectedValue(new Error('Authentication session is not active'));
    const verifyAsync = jest.fn().mockResolvedValue({ sub: 'admin-1', role: 'ADMIN', surface: 'ADMIN', sid: 'revoked', exp: futureExpiry() });
    const { gateway } = createGateway(true, verifyAsync, validate);
    const client = { handshake: { auth: { token: 'revoked-token' } }, emit: jest.fn(), join: jest.fn(), data: {} } as any;

    await expect(gateway.handleJoinAdmin(client)).resolves.toEqual({ ok: false });
    expect(validate).toHaveBeenCalledTimes(1);
    expect(client.join).not.toHaveBeenCalled();
  });

  it('rejects tokens lacking an expiration and does not validate their session', async () => {
    const validate = jest.fn();
    const verifyAsync = jest.fn().mockResolvedValue({ sub: 'admin-1', role: 'ADMIN', surface: 'ADMIN', sid: 'session-1' });
    const { gateway } = createGateway(true, verifyAsync, validate);
    const client = { handshake: { auth: { token: 'no-exp-token' } }, emit: jest.fn(), join: jest.fn(), data: {} } as any;

    await expect(gateway.handleJoinAdmin(client)).resolves.toEqual({ ok: false });
    expect(validate).not.toHaveBeenCalled();
  });

  it('uses validated userId for heartbeat and disconnects revoked Admin sessions', async () => {
    const { gateway, getSecurityHandler, unsubscribe } = createGateway();
    const disconnectSockets = jest.fn();
    const inRoom = jest.fn().mockReturnValue({ disconnectSockets });
    const to = jest.fn().mockReturnValue({ emit: jest.fn() });
    (gateway as any).server = { in: inRoom, to };
    gateway.onModuleInit();
    const touch = (gateway as any).d1.touchUserLastActive as jest.Mock;
    const client = { id: 'socket-1', data: { authenticatedUser: { userId: 'admin-1', sessionId: 'session-1', surface: 'ADMIN' } } } as any;
    await gateway.handleHeartbeat(client);
    expect(touch).toHaveBeenCalledWith('admin-1');
    getSecurityHandler()?.({ type: 'LOGOUT', sessionId: 'session-1' });
    expect(inRoom).toHaveBeenCalledWith('auth-session:session-1');
    expect(disconnectSockets).toHaveBeenCalledWith(true);
    getSecurityHandler()?.({ type: 'LOGOUT_ALL', userId: 'admin-1', surface: 'ADMIN' });
    expect(inRoom).toHaveBeenCalledWith('auth-user:ADMIN:admin-1');
    gateway.handleDisconnect(client);
    gateway.onModuleDestroy();
    expect(unsubscribe).toHaveBeenCalledTimes(1);
  });
});
