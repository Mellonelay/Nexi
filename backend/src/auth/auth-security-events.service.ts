import { Injectable, Logger } from '@nestjs/common';
import { EventEmitter } from 'node:events';
import { AuthSurface } from './auth.types';

export type AuthSecurityEventType =
  | 'LOGIN_SUCCEEDED'
  | 'REFRESH_SUCCEEDED'
  | 'REFRESH_ROTATED'
  | 'REFRESH_REJECTED'
  | 'REFRESH_REUSE_DETECTED'
  | 'LOGOUT'
  | 'LOGOUT_ALL'
  | 'SECURITY_PASSWORD_CHANGED'
  | 'MFA_ENABLED'
  | 'MFA_DISABLED';

export interface AuthSecurityEvent {
  readonly type: AuthSecurityEventType;
  readonly occurredAt: Date;
  readonly userId?: string;
  readonly sessionId?: string;
  readonly surface?: AuthSurface;
  readonly reason?: string;
}

/** Emits redacted authentication lifecycle events; raw credentials never enter the event payload. */
@Injectable()
export class AuthSecurityEventsService {
  private readonly emitter = new EventEmitter();
  private readonly logger = new Logger(AuthSecurityEventsService.name);

  on(listener: (event: AuthSecurityEvent) => void): () => void {
    // A disconnected or faulty socket listener must not turn a successful
    // durable session rotation/revocation into an apparent API failure.
    const guardedListener = (event: AuthSecurityEvent) => {
      try {
        listener(event);
      } catch (error) {
        this.logger.warn('Security-event subscriber failed after durable auth transition: ' +
          (error instanceof Error ? error.message : 'unknown error'));
      }
    };
    this.emitter.on('auth.security', guardedListener);
    return () => this.emitter.off('auth.security', guardedListener);
  }

  emit(event: AuthSecurityEvent): void {
    this.emitter.emit('auth.security', event);
  }
}
