import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { userInfo } from 'node:os';
import { AdminRoleProvisioningModule } from './admin-role-provisioning.module';
import { AdminRoleProvisioningService } from './admin-role-provisioning.service';

async function readSecret(prompt: string): Promise<string> {
  if (!process.stdin.isTTY || !process.stdout.isTTY || typeof process.stdin.setRawMode !== 'function') {
    throw new Error('Creating the Superadmin account requires an interactive secure TTY');
  }
  process.stdout.write(prompt);
  const stdin = process.stdin;
  const wasRaw = stdin.isRaw;
  stdin.setRawMode(true);
  stdin.resume();
  return new Promise((resolve, reject) => {
    let value = '';
    const finish = (error?: Error) => {
      stdin.off('data', onData);
      stdin.setRawMode(Boolean(wasRaw));
      stdin.pause();
      process.stdout.write('\n');
      if (error) reject(error); else resolve(value);
    };
    const onData = (chunk: Buffer) => {
      for (const byte of chunk) {
        if (byte === 3) return finish(new Error('Credential entry cancelled'));
        if (byte === 13 || byte === 10) return finish();
        if (byte === 8 || byte === 127) value = value.slice(0, -1);
        else if (byte >= 32 && byte <= 126) value += String.fromCharCode(byte);
      }
    };
    stdin.on('data', onData);
  });
}

async function main() {
  const action = process.argv[2];
  if (action !== 'inspect' && action !== 'reconcile') {
    throw new Error('Usage: admin-role-provisioning <inspect|reconcile>');
  }
  const context = await NestFactory.createApplicationContext(AdminRoleProvisioningModule, { logger: false });
  try {
    const service = context.get(AdminRoleProvisioningService);
    const snapshot = await service.inspect();
    if (action === 'inspect') {
      process.stdout.write(`${JSON.stringify({ accounts: snapshot }, null, 2)}\n`);
      return;
    }
    const superadmin = snapshot.find((account) => account.email === 'superadmin@nexitrading.app');
    let newSuperAdminPassword: string | undefined;
    if (!superadmin?.id) {
      const first = await readSecret('New Superadmin password (12+ characters, hidden): ');
      const second = await readSecret('Confirm new Superadmin password (hidden): ');
      if (first.length < 12 || first !== second) throw new Error('Superadmin passwords must match and meet the 12 character minimum');
      newSuperAdminPassword = first;
    }
    const result = await service.reconcile({ actor: userInfo().username, newSuperAdminPassword });
    process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
  } finally {
    await context.close();
  }
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : 'Admin role provisioning failed';
  process.stderr.write(`${message}\n`);
  process.exitCode = 1;
});
