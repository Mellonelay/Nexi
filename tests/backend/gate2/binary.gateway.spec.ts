import { JwtService } from '@nestjs/jwt';
import { BinaryGateway } from "../../../backend/src/binary/binary.gateway";

describe('Gate2 Binary realtime boundary', () => {
  const tokenService = new JwtService({ secret: 'gate2-gateway-test-secret' });

  it('joins only the verified public JWT subject and revocable session rooms', async () => {
    const jwtStrategy = { validate: jest.fn().mockResolvedValue({ userId: 'verified-user', surface: 'PUBLIC', sessionId: 'session-1' }) };
    const gateway = new BinaryGateway(tokenService, jwtStrategy as never, {} as never);
    const join = jest.fn();
    const disconnect = jest.fn();
    const token = tokenService.sign({ sub: 'verified-user', surface: 'PUBLIC', sid: 'session-1', exp: Math.floor(Date.now() / 1000) + 60 });

    await gateway.handleConnection({ handshake: { auth: { token }, headers: {} }, join, disconnect, once: jest.fn() } as never);

    expect(jwtStrategy.validate).toHaveBeenCalledWith(expect.objectContaining({ sid: 'session-1' }));
    expect(join).toHaveBeenCalledWith('verified-user');
    expect(join).toHaveBeenCalledWith('auth-session:session-1');
    expect(disconnect).not.toHaveBeenCalled();
  });

  it('rejects an otherwise signed Public token without a validated active session', async () => {
    const jwtStrategy = { validate: jest.fn().mockResolvedValue({ userId: 'verified-user', surface: 'PUBLIC' }) };
    const gateway = new BinaryGateway(tokenService, jwtStrategy as never, {} as never);
    const join = jest.fn();
    const disconnect = jest.fn();
    await gateway.handleConnection({
      handshake: { auth: { token: tokenService.sign({ sub: 'verified-user', surface: 'PUBLIC', exp: Math.floor(Date.now() / 1000) + 60 }) }, headers: {} },
      join, disconnect,
    } as never);
    expect(join).not.toHaveBeenCalled();
    expect(disconnect).toHaveBeenCalledWith(true);
  });

  it('disconnects the verified public socket when its access-token expiry passes', async () => {
    jest.useFakeTimers();
    try {
      const jwtStrategy = { validate: jest.fn().mockResolvedValue({ userId: 'verified-user', surface: 'PUBLIC', sessionId: 'session-1' }) };
      const gateway = new BinaryGateway(tokenService, jwtStrategy as never, {} as never);
      const disconnect = jest.fn();
      const expiresAt = Math.floor(Date.now() / 1000) + 2;
      const token = tokenService.sign({ sub: 'verified-user', surface: 'PUBLIC', sid: 'session-1', exp: expiresAt });
      await gateway.handleConnection({ handshake: { auth: { token }, headers: {} }, join: jest.fn(), disconnect, once: jest.fn() } as never);
      expect(disconnect).not.toHaveBeenCalled();
      await jest.advanceTimersByTimeAsync(2_100);
      expect(disconnect).toHaveBeenCalledWith(true);
    } finally {
      jest.useRealTimers();
    }
  });

  it('rejects signed Public JWTs without an expiration rather than leaving a permanent socket', async () => {
    const jwtStrategy = { validate: jest.fn().mockResolvedValue({ userId: 'verified-user', surface: 'PUBLIC', sessionId: 'session-1' }) };
    const gateway = new BinaryGateway(tokenService, jwtStrategy as never, {} as never);
    const disconnect = jest.fn();
    await gateway.handleConnection({
      handshake: { auth: { token: tokenService.sign({ sub: 'verified-user', surface: 'PUBLIC', sid: 'session-1' }) }, headers: {} },
      join: jest.fn(), disconnect,
    } as never);
    expect(disconnect).toHaveBeenCalledWith(true);
    expect(jwtStrategy.validate).not.toHaveBeenCalled();
  });

  it('disconnects a rotated Public session without disconnecting its replacement room', () => {
    let listener: ((event: any) => void) | undefined;
    const securityEvents = { on: jest.fn((fn) => { listener = fn; return jest.fn(); }) };
    const gateway = new BinaryGateway(tokenService, {} as never, securityEvents as never);
    const disconnectSockets = jest.fn();
    const inRoom = jest.fn(() => ({ disconnectSockets }));
    (gateway as any).server = { in: inRoom };
    gateway.onModuleInit();
    listener?.({ type: 'REFRESH_ROTATED', sessionId: 'predecessor', surface: 'PUBLIC', userId: 'user-1' });
    expect(inRoom).toHaveBeenCalledWith('auth-session:predecessor');
    expect(inRoom).not.toHaveBeenCalledWith('auth-session:replacement');
    expect(disconnectSockets).toHaveBeenCalledWith(true);
    gateway.onModuleDestroy();
  });

  it('rejects missing, invalid, and Admin-surface tokens', async () => {
    const jwtStrategy = { validate: jest.fn().mockResolvedValue({ userId: 'admin', surface: 'ADMIN', sessionId: 'admin-session' }) };
    const gateway = new BinaryGateway(tokenService, jwtStrategy as never, {} as never);
    for (const auth of [{}, { token: 'invalid' }, { token: tokenService.sign({ sub: 'admin', surface: 'ADMIN' }) }]) {
      const disconnect = jest.fn();
      await gateway.handleConnection({ handshake: { auth, headers: {} }, join: jest.fn(), disconnect } as never);
      expect(disconnect).toHaveBeenCalledWith(true);
    }
  });
});
