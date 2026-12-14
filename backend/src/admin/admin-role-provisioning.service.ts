import { Injectable } from '@nestjs/common';
import { randomInt, randomUUID } from 'node:crypto';
import * as bcrypt from 'bcrypt';
import { SqlitePrismaService } from '../sqlite/sqlite-prisma.service';

const NORMAL_ADMIN = { email: 'admin@nexitrading.app', roleId: 'ADMIN' } as const;
const SUPER_ADMIN = { email: 'superadmin@nexitrading.app', roleId: 'SUPER_ADMIN' } as const;
const TARGETS = [NORMAL_ADMIN, SUPER_ADMIN] as const;

export type AdminRoleProvisioningSnapshot = {
  email: (typeof TARGETS)[number]['email'];
  id: string | null;
  baseRole: string | null;
  assignedRole: string | null;
};

type ReconciliationTarget = {
  email: string;
  user: any;
  roleId: 'ADMIN' | 'SUPER_ADMIN';
  created: boolean;
};

function toSnapshot(email: (typeof TARGETS)[number]['email'], user: any): AdminRoleProvisioningSnapshot {
  return { email, id: user.id, baseRole: user.role, assignedRole: user.adminRoleAssignment?.roleId ?? null };
}

/**
 * Operator-only Admin identity reconciliation. This service is deliberately
 * absent from HTTP controllers. Every account, role, session and audit change
 * commits through the application's SQLite Prisma transaction.
 */
@Injectable()
export class AdminRoleProvisioningService {
  constructor(private readonly prisma: SqlitePrismaService) {}

  async inspect(): Promise<AdminRoleProvisioningSnapshot[]> {
    const users = await this.prisma.user.findMany({
      where: { email: { in: TARGETS.map((target) => target.email) } },
      select: {
        id: true,
        email: true,
        role: true,
        adminRoleAssignment: { select: { roleId: true } },
      },
    });
    const missing = { id: null, role: null, adminRoleAssignment: { roleId: null } };
    const byEmail = new Map<string, any>(TARGETS.map((target) => [target.email, missing]));
    for (const user of users) byEmail.set(user.email, user);
    return [
      toSnapshot(NORMAL_ADMIN.email, byEmail.get(NORMAL_ADMIN.email)!),
      toSnapshot(SUPER_ADMIN.email, byEmail.get(SUPER_ADMIN.email)!),
    ];
  }

  async reconcile(input: { actor: string; newSuperAdminPassword?: string }) {
    const password = input.newSuperAdminPassword;
    if (password !== undefined && password.length < 12) {
      throw new Error('Superadmin password must meet the 12 character minimum');
    }
    const passwordHash = password === undefined ? undefined : await bcrypt.hash(password, 12);
    return this.prisma.$transaction((tx: any) =>
      this.reconcileInTransaction(tx, input.actor, passwordHash),
    );
  }

  private async reconcileInTransaction(tx: any, actor: string, passwordHash?: string) {
    const normal = await this.requireBaseAdmin(tx, NORMAL_ADMIN.email, 'Normal Admin');
    const superadmin = await this.getOrCreateSuperAdmin(tx, passwordHash);
    const normalResult = await this.reconcileTarget(tx, {
      email: NORMAL_ADMIN.email, user: normal, roleId: NORMAL_ADMIN.roleId, created: false,
    }, actor);
    const superResult = await this.reconcileTarget(tx, {
      email: SUPER_ADMIN.email, user: superadmin.user,
      roleId: SUPER_ADMIN.roleId, created: superadmin.created,
    }, actor);
    return { actor, accounts: [normalResult, superResult] };
  }

  private async requireBaseAdmin(tx: any, email: string, label: string) {
    const user = await tx.user.findUnique({ where: { email } });
    if (!user || user.role !== 'ADMIN') {
      throw new Error(`The designated ${label} account must exist with base role ADMIN`);
    }
    return user;
  }

  private async getOrCreateSuperAdmin(tx: any, passwordHash?: string) {
    const existing = await tx.user.findUnique({ where: { email: SUPER_ADMIN.email } });
    if (existing) {
      if (existing.role !== 'ADMIN') {
        throw new Error('The designated Superadmin account must have base role ADMIN');
      }
      return { user: existing, created: false };
    }
    if (!passwordHash) {
      throw new Error('A secure TTY password is required to create the Superadmin account');
    }
    const userCode = await this.allocateUserCode(tx);
    const user = await tx.user.create({
      data: {
        id: randomUUID(), userCode, email: SUPER_ADMIN.email, password: passwordHash,
        role: 'ADMIN', forceOutcome: 'NORMAL', wallet: { create: { id: randomUUID() } },
      },
    });
    return { user, created: true };
  }

  private async allocateUserCode(tx: any): Promise<number> {
    for (let attempt = 0; attempt < 12; attempt += 1) {
      const candidate = randomInt(100_000, 1_000_000);
      const collision = await tx.user.findUnique({
        where: { userCode: candidate }, select: { id: true },
      });
      if (!collision) return candidate;
    }
    throw new Error('Could not allocate a unique operator account code');
  }

  private async reconcileTarget(tx: any, target: ReconciliationTarget, actor: string) {
    const before = await tx.adminRoleAssignment.findUnique({
      where: { userId: target.user.id },
    });
    const previousRole = before?.roleId ?? null;
    await tx.adminRoleAssignment.upsert({
      where: { userId: target.user.id },
      create: {
        id: randomUUID(), userId: target.user.id, roleId: target.roleId, assignedBy: actor,
      },
      update: { roleId: target.roleId, assignedBy: actor },
    });
    const revoked = await tx.authSession.updateMany({
      where: { userId: target.user.id, revokedAt: null },
      data: { revokedAt: new Date(), revokeReason: 'ADMIN_ROLE_RECONCILIATION' },
    });
    await tx.adminAuditLog.create({
      data: {
        id: randomUUID(), adminId: actor, action: 'ADMIN_ROLE_RECONCILED',
        target: target.user.id,
        details: JSON.stringify({
          targetEmail: target.email, baseRole: 'ADMIN', previousRole,
          assignedRole: target.roleId, revokedSessionCount: revoked.count,
          accountCreated: target.created, reason: 'Owner-authorized production role reconciliation',
        }),
      },
    });
    return {
      email: target.email, userId: target.user.id, baseRole: 'ADMIN',
      previousRole, assignedRole: target.roleId, revokedSessionCount: revoked.count,
      accountCreated: target.created,
    };
  }
}
