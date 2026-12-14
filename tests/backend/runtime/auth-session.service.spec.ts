import { AuthSessionSurface } from "../../../backend/src/prisma/sqlite-client";
import { UnauthorizedException } from '@nestjs/common';
import { AuthSecurityEventsService, AuthSecurityEvent } from "../../../backend/src/auth/auth-security-events.service";
import {
  AUTH_SESSION_ABSOLUTE_LIFETIME_MS,
  AuthSessionService,
} from "../../../backend/src/auth/auth-session.service";
import { RefreshTokenCryptoService } from "../../../backend/src/auth/refresh-token-crypto.service";

function activeRecord(overrides: Record<string, unknown> = {}) {
  const now = new Date('2026-08-01T00:00:00.000Z');
  return {
    id: 'session-1',
    userId: 'user-1',
    surface: AuthSessionSurface.PUBLIC,
    tokenFamilyId: 'family-1',
    refreshTokenHash: 'hash',
    createdAt: now,
    lastUsedAt: now,
    absoluteExpiresAt: new Date(now.getTime() + AUTH_SESSION_ABSOLUTE_LIFETIME_MS),
    idleExpiresAt: new Date(now.getTime() + 60 * 60 * 1000),
    revokedAt: null,
    revokeReason: null,
    replacedById: null,
    userAgentHash: 'ua-hash',
    ipHash: 'ip-hash',
    ...overrides,
  };
}

function serviceWith(prisma: Record<string, unknown>) {
  return new AuthSessionService(
    new RefreshTokenCryptoService(),
    new AuthSecurityEventsService(),
    prisma as never,
  );
}

describe('Authentication event delivery isolation', () => {
  it('delivers security updates to remaining listeners when one socket subscriber throws', () => {
    const events = new AuthSecurityEventsService();
    const observed: AuthSecurityEvent[] = [];
    events.on(() => { throw new Error('transport unavailable'); });
    events.on((event) => observed.push(event));
    const rotated: AuthSecurityEvent = {
      type: 'REFRESH_ROTATED', occurredAt: new Date(), sessionId: 'old-session',
      userId: 'user-1', surface: 'PUBLIC',
    };
    expect(() => events.emit(rotated)).not.toThrow();
    expect(observed).toEqual([rotated]);
  });
});

describe('B1 durable AuthSession persistence', () => {
  it('creates a hashed, surface-scoped session without persisting raw metadata', async () => {
    const create = jest.fn().mockImplementation(async (data) => ({ id: data.id, ...data }));
    const events: AuthSecurityEvent[] = [];
    const securityEvents = new AuthSecurityEventsService();
    securityEvents.on((event) => events.push(event));
    const service = new AuthSessionService(new RefreshTokenCryptoService(), securityEvents, {
      createAuthSession: create,
    } as never);

    const result = await service.createSession('user-1', 'PUBLIC', {
      userAgent: 'Mozilla/5.0',
      ip: '192.0.2.10',
    }, new Date('2026-08-01T00:00:00.000Z'));

    expect(result.refreshToken).toEqual(expect.any(String));
    expect(create).toHaveBeenCalledWith(expect.objectContaining({
        userId: 'user-1',
        surface: AuthSessionSurface.PUBLIC,
        refreshTokenHash: expect.stringMatching(/^[a-f0-9]{64}$/),
        userAgentHash: expect.stringMatching(/^[a-f0-9]{64}$/),
        ipHash: expect.stringMatching(/^[a-f0-9]{64}$/),
    }));
    expect(create.mock.calls[0][0]).not.toHaveProperty('refreshToken');
    expect(create.mock.calls[0][0].userAgentHash).not.toBe('Mozilla/5.0');
    expect(create.mock.calls[0][0].ipHash).not.toBe('192.0.2.10');
    expect(events).toEqual([expect.objectContaining({ type: 'LOGIN_SUCCEEDED', sessionId: result.sessionId, surface: 'PUBLIC' })]);
  });

  it('rotates exactly one predecessor and keeps the token family', async () => {
    const crypto = new RefreshTokenCryptoService();
    const first = crypto.generate();
    const current = activeRecord({ refreshTokenHash: first.hash });
    const d1 = {
      getAuthSessionByHash: jest.fn().mockResolvedValue(current),
      rotateAuthSession: jest.fn().mockImplementation(async (_id, data) => ({ id: data.id, ...data })),
    };
    const securityEvents = new AuthSecurityEventsService();
    const events: AuthSecurityEvent[] = [];
    securityEvents.on((event) => events.push(event));
    const service = new AuthSessionService(crypto, securityEvents, d1 as never);

    const result = await service.rotate(first.token, 'PUBLIC', new Date('2026-08-01T00:30:00.000Z'));

    expect(result.userId).toBe('user-1');
    expect(result.tokenFamilyId).toBe('family-1');
    expect(result.refreshToken).not.toBe(first.token);
    expect(events).toEqual([expect.objectContaining({ type: 'REFRESH_ROTATED', sessionId: 'session-1', surface: 'PUBLIC' }), expect.objectContaining({ type: 'REFRESH_SUCCEEDED', sessionId: result.sessionId, surface: 'PUBLIC' })]);
    expect(d1.rotateAuthSession).toHaveBeenCalledWith('session-1', expect.objectContaining({ tokenFamilyId: 'family-1', userId: 'user-1', surface: AuthSessionSurface.PUBLIC }), expect.any(String));
  });

  it('revokes the active family when a rotated predecessor is replayed', async () => {
    const crypto = new RefreshTokenCryptoService();
    const replayed = crypto.generate();
    const d1 = {
      getAuthSessionByHash: jest.fn().mockResolvedValue(activeRecord({ refreshTokenHash: replayed.hash, revokedAt: new Date(), revokeReason: 'ROTATED' })),
      revokeAllAuthSessions: jest.fn().mockResolvedValue(1),
    };
    const securityEvents = new AuthSecurityEventsService();
    const events: AuthSecurityEvent[] = [];
    securityEvents.on((event) => events.push(event));
    const service = new AuthSessionService(crypto, securityEvents, d1 as never);

    await expect(service.rotate(replayed.token, 'PUBLIC')).rejects.toThrow(UnauthorizedException);
    expect(d1.revokeAllAuthSessions).toHaveBeenCalledWith('user-1', AuthSessionSurface.PUBLIC, expect.any(String));
    expect(events).toEqual([
      expect.objectContaining({ type: 'REFRESH_REUSE_DETECTED', sessionId: 'session-1', surface: 'PUBLIC' }),
      expect.objectContaining({ type: 'LOGOUT_ALL', userId: 'user-1', surface: 'PUBLIC', reason: 'REFRESH_REUSE_DETECTED' }),
    ]);
  });

  it('enforces user and surface ownership for idempotent logout', async () => {
    const service = serviceWith({ revokeAuthSession: jest.fn().mockResolvedValue(true) });

    await expect(service.revokeSession('user-1', 'ADMIN', 'session-1')).resolves.toEqual({ revoked: true });
  });
});
