import { BadRequestException, ConflictException, Injectable, Optional, UnauthorizedException } from '@nestjs/common';
import { UsersService } from '../users/users.service';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { LoginDto } from './auth.dto';
import { AuthSurface, LoginUser } from './auth.types';
import { Role } from '../prisma/sqlite-client';
import { randomUUID, randomBytes } from 'node:crypto';
import { AuthSessionService } from './auth-session.service';
import type { AuthSessionMetadata } from './auth-session.service';
import { AuthSecurityEventsService } from './auth-security-events.service';
import { TOTP } from 'otpauth';

@Injectable()
export class AuthService {
  constructor(
    private readonly usersService: UsersService,
    private readonly jwtService: JwtService,
    @Optional() private readonly authSessionService?: AuthSessionService,
    @Optional() private readonly securityEvents?: AuthSecurityEventsService,
  ) {}

  async validateUser(credentials: LoginDto): Promise<LoginUser | null> {
    const user = await this.usersService.findOne(credentials.email);
    if (user?.password && (await bcrypt.compare(credentials.password, user.password))) {
      return {
        id: user.id,
        publicId: user.userCode.toString(),
        email: user.email,
        role: user.role,
        kycStatus: user.kyc?.status ?? 'NOT_SUBMITTED',
      };
    }
    return null;
  }

  async validateAdmin(credentials: LoginDto): Promise<LoginUser | null> {
    const user = await this.validateUser(credentials);
    return user?.role === Role.ADMIN ? user : null;
  }

  async login(user: LoginUser, surface: AuthSurface = 'PUBLIC', metadata: AuthSessionMetadata = {}) {
    // JWTs must always bind to a persisted, revocable session.
    if (!this.authSessionService)
      throw new UnauthorizedException('Session persistence is unavailable');
    const session = Object.keys(metadata).length > 0
      ? await this.authSessionService.createSession(user.id, surface, metadata)
      : await this.authSessionService.createSession(user.id, surface);
    const payload = {
      email: user.email,
      sub: user.id,
      role: user.role,
      surface,
      sid: session.sessionId,
      jti: randomUUID(),
    };
    return {
      access_token: this.jwtService.sign(payload),
      refresh_token: session.refreshToken,
      user: {
          id: user.publicId ?? user.id,
          email: user.email,
          role: user.role,
          kycStatus: user.kycStatus || 'NOT_SUBMITTED'
      }
    };
  }

  async refresh(refreshToken: string, surface: AuthSurface) {
    if (!this.authSessionService) {
      throw new UnauthorizedException('Session persistence is unavailable');
    }
    const rotated = await this.authSessionService.rotate(refreshToken, surface);
    const user = await this.usersService.findById(rotated.userId);
    if (!user || (surface === 'ADMIN' && user.role !== Role.ADMIN)) {
      await this.authSessionService.revokeSession(rotated.userId, surface, rotated.sessionId, 'SECURITY_ACTION');
      throw new UnauthorizedException('Authentication principal is not authorized');
    }
    const payload = {
      email: user.email,
      sub: user.id,
      role: user.role,
      surface,
      sid: rotated.sessionId,
      jti: randomUUID(),
    };
    return {
      access_token: this.jwtService.sign(payload),
      refresh_token: rotated.refreshToken,
      user: { id: user.userCode.toString(), email: user.email, role: user.role, kycStatus: user.kycStatus ?? 'NOT_SUBMITTED' },
    };
  }

  async updateProfile(userId: string, patch: { displayName?: string; email?: string }) {
    await this.usersService.updateProfile(userId, patch);
    const user = await this.usersService.findById(userId);
    if (!user) throw new UnauthorizedException('Authentication principal is unavailable');
    return this.usersService.findById(userId);
  }

  async getPreferences(userId: string) {
    return this.usersService.getPreferences(userId);
  }

  async updatePreferences(userId: string, patch: { locale?: string; timezone?: string; theme?: string; notificationSettings?: Record<string, boolean>; tradingSettings?: Record<string, unknown> }) {
    return this.usersService.updatePreferences(userId, patch);
  }

  async changeSecurityPassword(userId: string, currentSecurityPassword: string | undefined, newSecurityPassword: string) {
    const rotated = await this.usersService.changeSecurityPassword(userId, currentSecurityPassword, newSecurityPassword);
    if (rotated) {
      this.securityEvents?.emit({ type: 'LOGOUT_ALL', occurredAt: new Date(), userId, surface: 'PUBLIC', reason: 'LOGOUT_ALL' });
    }
    this.securityEvents?.emit({ type: 'SECURITY_PASSWORD_CHANGED', occurredAt: new Date(), userId });
  }

  private mfaCodes(mfa: Record<string, unknown>): string[] {
    if (typeof mfa.backupCodes !== 'string') return [];
    try {
      const codes: unknown = JSON.parse(mfa.backupCodes);
      return Array.isArray(codes) && codes.every(c => typeof c === 'string') ? codes as string[] : [];
    } catch { return []; }
  }

  private totpStep(userId: string, secret: string, token: string): string | null {
    const totp = new TOTP({ issuer: 'NEXI', label: `user-${userId}`, algorithm: 'SHA1', digits: 6, period: 30, secret });
    const timestamp = Date.now();
    const delta = totp.validate({ token, window: 1, timestamp });
    return delta === null ? null : new Date((totp.counter({ timestamp }) + delta) * totp.period * 1000).toISOString();
  }

  private async requireSecurityPassword(userId: string, password: string): Promise<string> {
    const user = await this.usersService.findById(userId);
    if (!user?.securityPasswordHash || !password || !await bcrypt.compare(password, user.securityPasswordHash)) throw new UnauthorizedException('Sensitive action confirmation failed');
    return user.securityPasswordHash;
  }

  private async factorNext(userId: string, mfa: Record<string, unknown>, token: string) {
    if (!mfa.enabled || typeof mfa.secret !== 'string' || !mfa.secret) throw new UnauthorizedException('MFA confirmation is unavailable');
    const last = mfa.lastUsedAt;
    const time = last == null ? -Infinity : typeof last === 'number' ? last : Date.parse(String(last));
    if (last != null && !Number.isFinite(time)) throw new UnauthorizedException('MFA confirmation is unavailable');
    const lastUsedAt = last == null ? null : new Date(time).toISOString();
    const step = this.totpStep(userId, mfa.secret, token);
    if (step !== null) {
      if (Date.parse(step) <= time) throw new UnauthorizedException('Invalid MFA token');
      return { enabled: true, secret: mfa.secret, backupCodes: typeof mfa.backupCodes === 'string' ? mfa.backupCodes : null, lastUsedAt: step };
    }
    const codes = this.mfaCodes(mfa);
    for (let i = 0; i < codes.length; i++) {
      if (await bcrypt.compare(token, codes[i])) {
        codes.splice(i, 1);
        return { enabled: true, secret: mfa.secret, backupCodes: JSON.stringify(codes), lastUsedAt };
      }
    }
    throw new UnauthorizedException('Invalid MFA token');
  }

  async setupMfa(userId: string, label: string) {
    const existing = await this.usersService.getUserMfa(userId);
    if (existing?.enabled) throw new ConflictException('Disable the existing MFA factor before setting up another');
    const totp = new TOTP({ issuer: 'NEXI', label: label || `user-${userId}`, algorithm: 'SHA1', digits: 6, period: 30 });
    const secret = totp.secret.base32, uri = totp.toString();
    if (!await this.usersService.compareAndSetUserMfa(userId, existing, { enabled: false, secret, backupCodes: null, lastUsedAt: null })) throw new ConflictException('MFA setup changed; try again');
    return { secret, uri };
  }

  async verifyMfaSetup(userId: string, token: string) {
    const mfa = await this.usersService.getUserMfa(userId);
    if (!mfa || typeof mfa.secret !== 'string' || !mfa.secret) throw new BadRequestException('MFA setup not initiated');
    if (mfa.enabled) throw new ConflictException('MFA is already enabled');
    const step = this.totpStep(userId, mfa.secret, token);
    if (step === null) throw new UnauthorizedException('Invalid MFA token');
    if (!await this.usersService.compareAndSetUserMfa(userId, mfa, { enabled: true, secret: mfa.secret, backupCodes: null, lastUsedAt: step })) throw new ConflictException('MFA setup changed; try again');
    this.securityEvents?.emit({ type: 'MFA_ENABLED', occurredAt: new Date(), userId });
    return { enabled: true };
  }

  async generateBackupCodes(userId: string, securityPassword: string, mfaToken: string) {
    const passwordHash = await this.requireSecurityPassword(userId, securityPassword);
    const mfa = await this.usersService.getUserMfa(userId);
    if (!mfa?.enabled) throw new ConflictException('MFA is not enabled');
    const next = await this.factorNext(userId, mfa, mfaToken);
    const rawCodes = Array.from({ length: 10 }, () => randomBytes(8).toString('hex').slice(0, 10).toUpperCase());
    const hashedCodes = await Promise.all(rawCodes.map(code => bcrypt.hash(code, 10)));
    if (!await this.usersService.compareAndSetUserMfa(userId, mfa, { ...next, backupCodes: JSON.stringify(hashedCodes) }, passwordHash)) throw new ConflictException('MFA state changed; try again');
    return { codes: rawCodes };
  }

  async disableMfa(userId: string, securityPassword: string, token?: string) {
    const passwordHash = await this.requireSecurityPassword(userId, securityPassword);
    const mfa = await this.usersService.getUserMfa(userId);
    if (!mfa) return { enabled: false };
    if (mfa.enabled) {
      if (!token) throw new UnauthorizedException('MFA token is required');
      await this.factorNext(userId, mfa, token);
    }
    if (!await this.usersService.compareAndSetUserMfa(userId, mfa, { enabled: false, secret: null, backupCodes: null, lastUsedAt: null }, passwordHash)) throw new ConflictException('MFA state changed; try again');
    this.securityEvents?.emit({ type: 'MFA_DISABLED', occurredAt: new Date(), userId });
    return { enabled: false };
  }

  async verifySensitiveAction(userId: string, securityPassword: string, mfaToken?: string): Promise<void> {
    const passwordHash = await this.requireSecurityPassword(userId, securityPassword);
    const mfa = await this.usersService.getUserMfa(userId);
    if (!mfa?.enabled) return;
    if (!mfaToken) throw new UnauthorizedException('MFA token is required');
    const next = await this.factorNext(userId, mfa, mfaToken);
    if (!await this.usersService.compareAndSetUserMfa(userId, mfa, next, passwordHash)) throw new UnauthorizedException('Invalid MFA token');
  }

  async getMfaState(userId: string) {
    const mfa = await this.usersService.getUserMfa(userId);
    if (!mfa) return { enabled: false, hasSecret: false, hasBackupCodes: false };
    return {
      enabled: Boolean(mfa.enabled),
      hasSecret: Boolean(mfa.secret),
      hasBackupCodes: this.mfaCodes(mfa).length > 0,
    };
  }

  async getSecurityState(userId: string) {
    const [user, mfa] = await Promise.all([this.usersService.findById(userId), this.usersService.getUserMfa(userId)]);
    return {
      passwordSet: Boolean(user?.securityPasswordHash),
      mfa: {
        enabled: Boolean(mfa?.enabled),
        hasSecret: Boolean(mfa?.secret),
        hasBackupCodes: Boolean(mfa && this.mfaCodes(mfa).length),
      },
    };
  }

  async listSessions(user: { userId: string; surface?: AuthSurface }) {
    if (!this.authSessionService || !user.surface) throw new UnauthorizedException('Authentication session is missing');
    return this.authSessionService.listSessions(user.userId, user.surface);
  }

  async revokeSession(user: { userId: string; surface?: AuthSurface }, sessionId: string) {
    if (!this.authSessionService || !user.surface) throw new UnauthorizedException('Authentication session is missing');
    return this.authSessionService.revokeSession(user.userId, user.surface, sessionId, 'SECURITY_ACTION');
  }

  async logout(user: { userId: string; surface?: AuthSurface; sessionId?: string }) {
    if (!this.authSessionService || !user.surface || !user.sessionId) {
      throw new UnauthorizedException('Authentication session is missing');
    }
    return this.authSessionService.revokeSession(user.userId, user.surface, user.sessionId);
  }

  async logoutAll(user: { userId: string; surface?: AuthSurface }) {
    if (!this.authSessionService || !user.surface) {
      throw new UnauthorizedException('Authentication session is missing');
    }
    return this.authSessionService.revokeAll(user.userId, user.surface);
  }
}
