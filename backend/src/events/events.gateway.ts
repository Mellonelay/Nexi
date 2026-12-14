import {
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
  OnGatewayInit,
  OnGatewayConnection,
  OnGatewayDisconnect,
} from "@nestjs/websockets";
import { Server, Socket } from "socket.io";
import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from "@nestjs/common";
import { RedisService } from "../redis/redis.service";
import { isCorsOriginAllowed } from "../runtime/runtime.config";
import { JwtService } from "@nestjs/jwt";
import { AuthenticatedUser, JwtPayload } from "../auth/auth.types";
import { JwtStrategy } from "../auth/jwt.strategy";
import { AuthSecurityEventsService } from "../auth/auth-security-events.service";
import { Role } from "../prisma/sqlite-client";
import { SqliteFinancialCommandGateway } from "../sqlite/sqlite-financial-command.gateway";

@Injectable()
@WebSocketGateway({
  cors: {
    origin: (origin, callback) => callback(null, isCorsOriginAllowed(origin)),
  },
})
export class EventsGateway
  implements
    OnGatewayInit,
    OnGatewayConnection,
    OnGatewayDisconnect,
    OnModuleInit,
    OnModuleDestroy
{
  @WebSocketServer()
  server: Server;

  private readonly logger = new Logger(EventsGateway.name);
  private connectedClients = new Map<string, string>(); // socketId -> userId
  private heartbeatTimer?: NodeJS.Timeout;
  private unsubscribeSecurityEvents?: () => void;

  constructor(
    private readonly redisService: RedisService,
    private readonly jwt: JwtService,
    private readonly d1: SqliteFinancialCommandGateway,
    private readonly jwtStrategy: JwtStrategy,
    private readonly securityEvents: AuthSecurityEventsService,
  ) {}

  afterInit() {
    this.startHeartbeatMonitor();
  }

  onModuleInit() {
    this.unsubscribeSecurityEvents = this.securityEvents.on((event) => {
      if (event.sessionId && ["LOGOUT", "REFRESH_ROTATED", "REFRESH_REJECTED", "REFRESH_REUSE_DETECTED"].includes(event.type)) {
        this.server?.in("auth-session:" + event.sessionId).disconnectSockets(true);
      } else if (event.type === "LOGOUT_ALL" && event.surface === "ADMIN" && event.userId) {
        this.server?.in("auth-user:ADMIN:" + event.userId).disconnectSockets(true);
      }
    });
  }

  onModuleDestroy() {
    this.unsubscribeSecurityEvents?.();
    this.unsubscribeSecurityEvents = undefined;
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = undefined;
    }
  }

  handleConnection(client: Socket) {
    // Client connected
    this.logger.log(`Client connected: ${client.id}`);
  }

  handleDisconnect(client: Socket) {
    const expiryTimer = client.data?.adminExpiryTimer as NodeJS.Timeout | undefined;
    if (expiryTimer) clearTimeout(expiryTimer);
    const userId = this.connectedClients.get(client.id);
    if (userId) {
      this.connectedClients.delete(client.id);
      this.broadcastSystemMetrics();
    }
    this.logger.log(`Client disconnected: ${client.id}`);
  }

  @SubscribeMessage("heartbeat")
  async handleHeartbeat(client: Socket) {
    const userId = (client.data.authenticatedUser as AuthenticatedUser | undefined)?.userId;
    if (userId) {
      this.connectedClients.set(client.id, userId);

      // Update Last Active in DB (Optimization: Don't await this to keep WS fast)
      const activityWrite = this.d1.touchUserLastActive(userId);
      activityWrite.catch(() => {}); // Fire and forget
    }

    // Respond with Pong (optional)
    return { status: "alive" };
  }

  @SubscribeMessage("join_admin")
  async handleJoinAdmin(client: Socket) {
    const authenticated = await this.authenticate(client);
    if (
      !authenticated ||
      authenticated.user.surface !== "ADMIN" ||
      authenticated.user.role !== Role.ADMIN
    ) {
      client.emit("error", { message: "Admin authentication is required" });
      return { ok: false };
    }
    client.data.authenticatedUser = authenticated.user;
    await client.join("admin_room");
    await client.join("auth-user:ADMIN:" + authenticated.user.userId);
    await client.join("auth-session:" + authenticated.user.sessionId);
    const previousTimer = client.data.adminExpiryTimer as NodeJS.Timeout | undefined;
    if (previousTimer) clearTimeout(previousTimer);
    const expiresInMs = Math.max(0, authenticated.expiresAt * 1000 - Date.now());
    client.data.adminExpiryTimer = setTimeout(() => client.disconnect(true), expiresInMs);
    (client.data.adminExpiryTimer as NodeJS.Timeout).unref?.();
    this.broadcastSystemMetrics(); // Send initial state
    return { ok: true };
  }

  private async authenticate(client: Socket): Promise<{ user: AuthenticatedUser; expiresAt: number } | null> {
    const token = client.handshake.auth?.token;
    if (typeof token !== "string" || !token) return null;
    try {
      const payload = await this.jwt.verifyAsync<JwtPayload & { exp?: number }>(token);
      if (!Number.isSafeInteger(payload.exp) || (payload.exp ?? 0) <= Date.now() / 1000) return null;
      // Recheck the revocable session and current persisted role; a valid JWT alone is insufficient.
      const user = await this.jwtStrategy.validate(payload);
      return { user, expiresAt: payload.exp! };
    } catch {
      return null;
    }
  }

  // Broadcast Metrics to Admin Room
  private broadcastSystemMetrics() {
    if (!this.server || !this.redisService.isAvailable()) {
      return;
    }
    const uniqueUsers = new Set(this.connectedClients.values()).size;
    this.server.to("admin_room").emit("systemMetrics", {
      onlineUsers: uniqueUsers,
      totalConnections: this.connectedClients.size,
      timestamp: new Date().toISOString(),
    });
  }

  // Periodic Pulse (Every 5 seconds)
  private startHeartbeatMonitor() {
    this.heartbeatTimer = setInterval(() => {
      this.broadcastSystemMetrics();
    }, 5000);
  }
}
