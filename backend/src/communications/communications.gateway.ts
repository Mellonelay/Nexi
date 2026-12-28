import { Injectable, Logger, OnModuleDestroy, OnModuleInit, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { MessageBody, SubscribeMessage, WebSocketGateway, WebSocketServer, ConnectedSocket, OnGatewayInit } from '@nestjs/websockets';
import { Namespace, Socket } from 'socket.io';
import { Redis } from 'ioredis';
import { CommunicationsService } from './communications.service';
import { RedisService } from '../redis/redis.service';
import { AuthenticatedUser, JwtPayload } from '../auth/auth.types';
import { JwtStrategy } from '../auth/jwt.strategy';
import { AuthSecurityEventsService } from '../auth/auth-security-events.service';
import { Role } from '../prisma/sqlite-client';
import { AdminPermissionGuard } from '../admin/admin-permission.guard';
import { isCorsOriginAllowed } from '../runtime/runtime.config';

export const ADMIN_COMMUNICATIONS_MESSAGES_ROOM = 'admin:communications:messages';
export const ADMIN_OPERATOR_ALERTS_ROOM = 'admin:operator-alerts';
export const ADMIN_BINARY_POSITIONS_ROOM = 'admin:binary-positions';

@Injectable()
@WebSocketGateway({ namespace: '/communications', cors: { origin: (origin, callback) => callback(null, isCorsOriginAllowed(origin)) } })
export class CommunicationsGateway implements OnGatewayInit, OnModuleInit, OnModuleDestroy {
  @WebSocketServer() server!: Namespace;
  private subscriber?: Redis;
  private sequence = 0;
  private readonly logger = new Logger(CommunicationsGateway.name);
  private subscriberRetryTimer?: NodeJS.Timeout;
  private subscriberRetryAttempt = 0;
  private destroyed = false;
  private unsubscribeSecurityEvents?: () => void;

  constructor(
    private readonly jwt: JwtService,
    private readonly jwtStrategy: JwtStrategy,
    private readonly adminPermissions: AdminPermissionGuard,
    private readonly redis: RedisService,
    private readonly service: CommunicationsService,
    private readonly securityEvents: AuthSecurityEventsService,
  ) {}

  afterInit(namespace: Namespace) {
    namespace.use((client, next) => {
      void this.authenticate(client).then(() => next()).catch(() => next(new Error('Unauthorized')));
    });
  }

  async onModuleInit() {
    this.destroyed = false;
    this.unsubscribeSecurityEvents = this.securityEvents.on((event) => {
      if (
        event.sessionId &&
        ['LOGOUT', 'REFRESH_ROTATED', 'REFRESH_REJECTED', 'REFRESH_REUSE_DETECTED'].includes(event.type)
      ) {
        this.server?.in(`auth-session:${event.sessionId}`).disconnectSockets(true);
      } else if (event.type === 'LOGOUT_ALL' && event.userId && event.surface) {
        this.server
          ?.in(`auth-user:${event.surface}:${event.userId}`)
          .disconnectSockets(true);
      }
    });
    await this.connectSubscriber();
  }

  async onModuleDestroy() {
    this.destroyed = true;
    this.unsubscribeSecurityEvents?.();
    this.unsubscribeSecurityEvents = undefined;
    if (this.subscriberRetryTimer) clearTimeout(this.subscriberRetryTimer);
    this.subscriberRetryTimer = undefined;
    if (this.subscriber) await this.redis.releaseSubscriber(this.subscriber);
    this.subscriber = undefined;
  }

  private async connectSubscriber() {
    if (this.destroyed || this.subscriber) return;
    if (!this.redis.isAvailable()) {
      this.scheduleSubscriberRetry();
      return;
    }
    let subscriber: Redis | undefined;
    try {
      subscriber = await this.redis.createSubscriber();
      await subscriber.subscribe('nexi:b8:communications');
      if (this.destroyed) {
        await this.redis.releaseSubscriber(subscriber).catch(() => undefined);
        return;
      }
      this.subscriber = subscriber;
      this.subscriberRetryAttempt = 0;
      subscriber.on('message', (_channel, message) => this.broadcast(message));
      // ioredis reconnects transiently, but terminal end is not recoverable.
      // A stale subscriber must not prevent the existing bounded retry path.
      subscriber.on('end', () => {
        if (this.destroyed || this.subscriber !== subscriber) return;
        this.subscriber = undefined;
        void this.redis.releaseSubscriber(subscriber).catch(() => undefined);
        this.logger.warn('Communications Redis subscription ended; retry scheduled.');
        this.scheduleSubscriberRetry();
      });
    } catch {
      if (subscriber) await this.redis.releaseSubscriber(subscriber).catch(() => undefined);
      this.subscriber = undefined;
      this.logger.warn('Communications Redis subscription unavailable; retry scheduled.');
      this.scheduleSubscriberRetry();
    }
  }

  private scheduleSubscriberRetry() {
    if (this.destroyed || this.subscriberRetryTimer) return;
    const delay = Math.min(1_000 * (2 ** this.subscriberRetryAttempt), 30_000);
    this.subscriberRetryAttempt += 1;
    this.subscriberRetryTimer = setTimeout(() => {
      this.subscriberRetryTimer = undefined;
      void this.connectSubscriber();
    }, delay);
    this.subscriberRetryTimer.unref?.();
  }

  async handleConnection(client: Socket) {
    const user = client.data.authenticatedUser as AuthenticatedUser;
    // The session was checked during namespace authentication, but an open
    // socket must not retain its rooms after the access token expires.
    const expiresAt = client.data.accessTokenExpiresAt as number;
    const expiryTimer = setTimeout(() => client.disconnect(true), Math.max(0, expiresAt * 1000 - Date.now()));
    expiryTimer.unref?.();
    client.once('disconnect', () => clearTimeout(expiryTimer));
    if (user.surface) {
      await client.join(`auth-user:${user.surface}:${user.userId}`);
    }
    if (user.sessionId) {
      await client.join(`auth-session:${user.sessionId}`);
    }
    if (user.surface === 'PUBLIC') {
      await client.join(`user:${user.userId}`);
      return;
    }
    if (await this.adminPermissions.hasPermission(user.userId, 'messages.view')) {
      await client.join(ADMIN_COMMUNICATIONS_MESSAGES_ROOM);
    }
    if (await this.adminPermissions.hasPermission(user.userId, 'operator_alerts.view')) {
      await client.join(ADMIN_OPERATOR_ALERTS_ROOM);
    }
    if (await this.adminPermissions.hasPermission(user.userId, 'binary.view')) {
      await client.join(ADMIN_BINARY_POSITIONS_ROOM);
    }
  }

  private async authenticate(client: Socket) {
    const token = client.handshake.auth?.token ?? client.handshake.headers.authorization?.replace(/^Bearer\s+/i, '');
    if (typeof token !== 'string' || !token) throw new UnauthorizedException('WebSocket authentication required');
    const payload = await this.jwt.verifyAsync<JwtPayload & { exp?: number }>(token);
    if (!Number.isSafeInteger(payload.exp) || (payload.exp ?? 0) <= Date.now() / 1000)
      throw new UnauthorizedException('WebSocket access token has no valid expiry');
    const user = await this.jwtStrategy.validate(payload);
    await this.authorizeCommunicationsUser(user);
    client.data.userId = user.userId;
    client.data.authenticatedUser = user;
    client.data.accessTokenExpiresAt = payload.exp;
  }

  private async authorizeCommunicationsUser(user: AuthenticatedUser) {
    if (user.surface === 'ADMIN' && user.role === Role.ADMIN) {
      const [canViewMessages, canViewAlerts, canViewBinary] = await Promise.all([
        this.adminPermissions.hasPermission(user.userId, 'messages.view'),
        this.adminPermissions.hasPermission(user.userId, 'operator_alerts.view'),
        this.adminPermissions.hasPermission(user.userId, 'binary.view'),
      ]);
      if (!canViewMessages && !canViewAlerts && !canViewBinary) throw new UnauthorizedException('Communications access is not allowed');
    } else if (user.surface !== 'PUBLIC' || user.role !== Role.USER) {
      throw new UnauthorizedException('Communications access is not allowed');
    }
  }

  @SubscribeMessage('snapshot')
  async snapshot(@ConnectedSocket() client: Socket, @MessageBody() _body: { sinceSequence?: number }) {
    if (!client.data.userId) throw new UnauthorizedException('WebSocket authentication required');
    const user = client.data.authenticatedUser as AuthenticatedUser;
    if (
      user.surface === 'ADMIN' &&
      user.role === Role.ADMIN &&
      !(await this.adminPermissions.hasPermission(user.userId, 'messages.view')) &&
      !(await this.adminPermissions.hasPermission(user.userId, 'operator_alerts.view'))
    ) {
      throw new UnauthorizedException('Communications snapshot access is not allowed');
    }
    return { type: 'communications.snapshot', sequence: this.sequence, data: await this.service.snapshot(client.data.userId) };
  }

  notifyOperatorAlertsChanged(userId?: string) {
    const room = userId ? 'auth-user:ADMIN:' + userId : ADMIN_OPERATOR_ALERTS_ROOM;
    this.server?.to(room).emit('operator-alerts.changed', { updatedAt: new Date().toISOString() });
  }

  notifyBinaryPositionsChanged() {
    this.server?.to(ADMIN_BINARY_POSITIONS_ROOM).emit('binary-positions.changed', { updatedAt: new Date().toISOString() });
  }

  private broadcast(raw: string) {
    try {
      const event = JSON.parse(raw) as { payload?: Record<string, unknown> };
      const payload = event.payload ?? {};
      const targets = [payload.userId, payload.senderId, payload.recipientId].filter((value): value is string => typeof value === 'string');
      this.sequence += 1;
      const message = { sequence: this.sequence, event };
      const supportEvent = targets.includes('support:nexi');
      for (const target of new Set(targets)) {
        if (target !== 'support:nexi') this.server.to(`user:${target}`).emit('communications.event', message);
      }
      if (supportEvent) this.server.to(ADMIN_COMMUNICATIONS_MESSAGES_ROOM).emit('communications.changed', { sequence: this.sequence });
    } catch { /* malformed transport payloads are ignored and durable state remains authoritative */ }
  }
}
