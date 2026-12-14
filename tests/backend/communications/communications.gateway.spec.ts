import { Role } from "../../../backend/src/prisma/sqlite-client";
import { CommunicationsGateway } from "../../../backend/src/communications/communications.gateway";

function makeGateway() {
  const jwt = { verifyAsync: jest.fn() };
  const jwtStrategy = { validate: jest.fn() };
  const adminPermissions = { hasPermission: jest.fn() };
  const redis = { isAvailable: jest.fn(() => false), createSubscriber: jest.fn(), releaseSubscriber: jest.fn() };
  const service = { snapshot: jest.fn() };
  const securityEvents = { on: jest.fn(() => jest.fn()) };
  const gateway = new CommunicationsGateway(jwt as never, jwtStrategy as never, adminPermissions as never, redis as never, service as never, securityEvents as never);
  const joins: string[] = [];
  const socket = {
    handshake: { auth: { token: 'token' }, headers: {} },
    data: {} as Record<string, unknown>,
    join: jest.fn(async (room: string) => { joins.push(room); }),
    once: jest.fn(),
    disconnect: jest.fn(),
  };
  let middleware: ((socket: typeof socket, next: (error?: Error) => void) => void) | undefined;
  const namespace = {
    use: jest.fn((fn: typeof middleware) => { middleware = fn; }),
    to: jest.fn((room: string) => ({ emit: jest.fn() })),
  };
  (gateway as any).server = namespace;
  gateway.afterInit(namespace as never);
  return { gateway, jwt, jwtStrategy, adminPermissions, socket, joins, namespace, authenticate: (next = jest.fn()) => {
    middleware!(socket as never, next);
    return next;
  } };
}

describe('CommunicationsGateway authenticated rooms', () => {
  it('retries the communications subscription after a startup Redis outage', async () => {
    jest.useFakeTimers();
    try {
      const subscriber = { subscribe: jest.fn().mockResolvedValue(1), on: jest.fn() };
      const redis = {
        isAvailable: jest.fn().mockReturnValueOnce(false).mockReturnValue(true),
        createSubscriber: jest.fn().mockResolvedValue(subscriber),
        releaseSubscriber: jest.fn().mockResolvedValue(undefined),
      };
      const securityEvents = { on: jest.fn(() => jest.fn()) };
      const gateway = new CommunicationsGateway({} as never, {} as never, {} as never, redis as never, {} as never, securityEvents as never);

      await gateway.onModuleInit();
      expect(redis.createSubscriber).not.toHaveBeenCalled();
      await jest.advanceTimersByTimeAsync(1_000);

      expect(redis.createSubscriber).toHaveBeenCalledTimes(1);
      expect(subscriber.subscribe).toHaveBeenCalledWith('nexi:b8:communications');
      await gateway.onModuleDestroy();
      expect(redis.releaseSubscriber).toHaveBeenCalledWith(subscriber);
    } finally {
      jest.useRealTimers();
    }
  });

  it('recreates a terminated communications subscriber without duplicating the previous connection', async () => {
    jest.useFakeTimers();
    try {
      const subscriberA = { subscribe: jest.fn().mockResolvedValue(1), on: jest.fn() };
      const subscriberB = { subscribe: jest.fn().mockResolvedValue(1), on: jest.fn() };
      const redis = {
        isAvailable: jest.fn().mockReturnValue(true),
        createSubscriber: jest.fn().mockResolvedValueOnce(subscriberA).mockResolvedValueOnce(subscriberB),
        releaseSubscriber: jest.fn().mockResolvedValue(undefined),
      };
      const securityEvents = { on: jest.fn(() => jest.fn()) };
      const gateway = new CommunicationsGateway({} as never, {} as never, {} as never, redis as never, {} as never, securityEvents as never);
      await gateway.onModuleInit();
      const terminal = subscriberA.on.mock.calls.find(([name]) => name === 'end')?.[1];
      expect(terminal).toEqual(expect.any(Function));
      terminal();
      expect(redis.releaseSubscriber).toHaveBeenCalledWith(subscriberA);
      await jest.advanceTimersByTimeAsync(1000);
      expect(redis.createSubscriber).toHaveBeenCalledTimes(2);
      expect(subscriberB.subscribe).toHaveBeenCalledWith('nexi:b8:communications');
      terminal(); // The obsolete connection cannot schedule another reconnect.
      await jest.advanceTimersByTimeAsync(30000);
      expect(redis.createSubscriber).toHaveBeenCalledTimes(2);
      await gateway.onModuleDestroy();
      expect(redis.releaseSubscriber).toHaveBeenCalledWith(subscriberB);
    } finally {
      jest.useRealTimers();
    }
  });

  it('accepts a validated Public user and joins only that user room', async () => {
    const ctx = makeGateway();
    ctx.jwt.verifyAsync.mockResolvedValue({ sub: 'customer-1', role: Role.USER, surface: 'PUBLIC', exp: Math.floor(Date.now() / 1000) + 60 });
    ctx.jwtStrategy.validate.mockResolvedValue({ userId: 'customer-1', role: Role.USER, surface: 'PUBLIC' });
    const next = ctx.authenticate();

    await new Promise<void>((resolve) => setImmediate(resolve));
    expect(next).toHaveBeenCalledWith();
    await ctx.gateway.handleConnection(ctx.socket as never);
    expect(ctx.joins).toEqual(['auth-user:PUBLIC:customer-1', 'user:customer-1']);
    expect(ctx.adminPermissions.hasPermission).not.toHaveBeenCalled();
  });

  it('disconnects a previously authenticated socket when its JWT expires', async () => {
    jest.useFakeTimers();
    try {
      const ctx = makeGateway();
      const exp = Math.floor(Date.now() / 1000) + 2;
      ctx.jwt.verifyAsync.mockResolvedValue({ sub: 'customer-1', role: Role.USER, surface: 'PUBLIC', exp });
      ctx.jwtStrategy.validate.mockResolvedValue({ userId: 'customer-1', role: Role.USER, surface: 'PUBLIC' });
      const next = ctx.authenticate();
      await jest.advanceTimersByTimeAsync(0);
      expect(next).toHaveBeenCalledWith();
      await ctx.gateway.handleConnection(ctx.socket as never);
      expect(ctx.socket.disconnect).not.toHaveBeenCalled();
      await jest.advanceTimersByTimeAsync(2_100);
      expect(ctx.socket.disconnect).toHaveBeenCalledWith(true);
    } finally {
      jest.useRealTimers();
    }
  });

  it('rejects otherwise valid tokens without an expiry before joining any rooms', async () => {
    const ctx = makeGateway();
    ctx.jwt.verifyAsync.mockResolvedValue({ sub: 'customer-1', role: Role.USER, surface: 'PUBLIC' });
    const next = ctx.authenticate();
    await new Promise<void>((resolve) => setImmediate(resolve));
    expect(next).toHaveBeenCalledWith(expect.any(Error));
    expect(ctx.jwtStrategy.validate).not.toHaveBeenCalled();
    expect(ctx.joins).toEqual([]);
  });

  it('rejects an Admin session without the messages.view permission', async () => {
    const ctx = makeGateway();
    ctx.jwt.verifyAsync.mockResolvedValue({ sub: 'admin-1', role: Role.ADMIN, surface: 'ADMIN', exp: Math.floor(Date.now() / 1000) + 60 });
    ctx.jwtStrategy.validate.mockResolvedValue({ userId: 'admin-1', role: Role.ADMIN, surface: 'ADMIN' });
    ctx.adminPermissions.hasPermission.mockResolvedValue(false);
    const next = ctx.authenticate();

    await new Promise<void>((resolve) => setImmediate(resolve));
    expect(ctx.adminPermissions.hasPermission).toHaveBeenCalledWith('admin-1', 'messages.view');
    expect(next).toHaveBeenCalledWith(expect.any(Error));
    expect(ctx.joins).toEqual([]);
  });

  it('lets a permitted Admin join the Messages invalidation room', async () => {
    const ctx = makeGateway();
    ctx.jwt.verifyAsync.mockResolvedValue({ sub: 'admin-1', role: Role.ADMIN, surface: 'ADMIN', exp: Math.floor(Date.now() / 1000) + 60 });
    ctx.jwtStrategy.validate.mockResolvedValue({ userId: 'admin-1', role: Role.ADMIN, surface: 'ADMIN' });
    ctx.adminPermissions.hasPermission.mockResolvedValue(true);
    const next = ctx.authenticate();

    await new Promise<void>((resolve) => setImmediate(resolve));
    expect(next).toHaveBeenCalledWith();
    await ctx.gateway.handleConnection(ctx.socket as never);
    expect(ctx.joins).toEqual(['auth-user:ADMIN:admin-1', 'admin:communications:messages', 'admin:operator-alerts', 'admin:binary-positions']);
  });

  it('sends support invalidations to Admin without message content and preserves customer events', () => {
    const ctx = makeGateway();
    const emitted = new Map<string, jest.Mock>();
    ctx.namespace.to.mockImplementation((room: string) => {
      const emit = jest.fn();
      emitted.set(room, emit);
      return { emit };
    });
    const event = {
      type: 'MESSAGE_SENT',
      payload: { senderId: 'customer-1', recipientId: 'support:nexi', body: 'private text', attachments: [{ id: 'private-file' }] },
    };

    (ctx.gateway as any).broadcast(JSON.stringify(event));

    expect(emitted.get('admin:communications:messages')).toHaveBeenCalledWith('communications.changed', expect.objectContaining({ sequence: 1 }));
    expect(JSON.stringify(emitted.get('admin:communications:messages')?.mock.calls)).not.toContain('private text');
    expect(emitted.get('user:customer-1')).toHaveBeenCalledWith('communications.event', expect.objectContaining({ event }));
    expect(emitted.has('user:support:nexi')).toBe(false);
  });
});
