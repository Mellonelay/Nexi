import { GUARDS_METADATA } from '@nestjs/common/constants';
import { CommunicationsController } from "../../../backend/src/communications/communications.controller";
import { AuthSurfaceGuard } from "../../../backend/src/auth/auth-surface.guard";
import { AUTH_SURFACE_METADATA } from "../../../backend/src/auth/auth-surface.decorator";
import { AuthSurface } from "../../../backend/src/auth/auth.types";
import { JwtAuthGuard } from "../../../backend/src/auth/jwt-auth.guard";
import { AdminPermissionGuard } from "../../../backend/src/admin/admin-permission.guard";
import { ADMIN_PERMISSION_KEY } from "../../../backend/src/admin/admin-permission.decorator";

const expectedSurface: Record<string, AuthSurface> = {
  supportThread: 'PUBLIC',
  supportMessage: 'PUBLIC',
  supportMessageByIntent: 'PUBLIC',
  uploadSupportAttachment: 'PUBLIC',
  getSupportAttachment: 'PUBLIC',
  message: 'PUBLIC',
  readMessage: 'PUBLIC',
  messages: 'PUBLIC',
  conversations: 'PUBLIC',
  reportConversation: 'PUBLIC',
  notifications: 'PUBLIC',
  unreadNotificationCount: 'PUBLIC',
  read: 'PUBLIC',
  createAnnouncement: 'ADMIN',
  updateAnnouncement: 'ADMIN',
  publishAnnouncement: 'ADMIN',
  adminMessages: 'ADMIN',
  markAdminMessageRead: 'ADMIN',
  adminMessageModeration: 'ADMIN',
  resolveMessageModeration: 'ADMIN',
  adminNotifications: 'ADMIN',
  sendAdminNotification: 'ADMIN',
  operatorAlertsList: 'ADMIN',
  markOperatorAlertRead: 'ADMIN',
  operatorAlertPreferences: 'ADMIN',
  updateOperatorAlertPreferences: 'ADMIN',
  adminLearnArticles: 'ADMIN',
  adminLearnCategories: 'ADMIN',
  createLearnCategory: 'ADMIN',
  updateLearnCategoryStatus: 'ADMIN',
  createLearn: 'ADMIN',
  updateLearn: 'ADMIN',
  publishLearn: 'ADMIN',
};

describe('CommunicationsController authentication surfaces', () => {
  const controller = CommunicationsController.prototype;

  it('declares an expected surface for every JWT-protected handler', () => {
    const jwtHandlers = Object.getOwnPropertyNames(controller).filter((name) => {
      const handler = controller[name as keyof typeof controller];
      return typeof handler === 'function'
        && (Reflect.getMetadata(GUARDS_METADATA, handler) as unknown[] | undefined)?.includes(JwtAuthGuard);
    });

    expect(jwtHandlers.sort()).toEqual(Object.keys(expectedSurface).sort());
  });

  it.each(Object.entries(expectedSurface))('%s requires the %s surface', (name, surface) => {
    const handler = controller[name as keyof typeof controller];
    const guards = Reflect.getMetadata(GUARDS_METADATA, handler) as unknown[] | undefined;

    expect(guards).toContain(JwtAuthGuard);
    expect(guards).toContain(AuthSurfaceGuard);
    expect(Reflect.getMetadata(AUTH_SURFACE_METADATA, handler)).toBe(surface);
  });

  it.each([
    ['adminNotifications', 'notifications.view'],
    ['sendAdminNotification', 'notifications.send'],
  ])('%s requires the %s permission', (name, permission) => {
    const handler = controller[name as keyof typeof controller];
    const guards = Reflect.getMetadata(GUARDS_METADATA, handler) as unknown[] | undefined;

    expect(guards).toContain(AdminPermissionGuard);
    expect(Reflect.getMetadata(ADMIN_PERMISSION_KEY, handler)).toBe(permission);
  });
});
