import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import Database from 'better-sqlite3';
import { ConfigModule } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { SqliteBridgeService } from "../../../backend/src/sqlite/sqlite-bridge.service";
import { SqlitePrismaModule } from "../../../backend/src/sqlite/sqlite-prisma.module";
import { SqlitePrismaService } from "../../../backend/src/sqlite/sqlite-prisma.service";
import { LocalSqliteBridgeService } from "../../../backend/src/sqlite/local-sqlite-bridge.service";

describe('NEXI SQLite Nest provider selection', () => {
  let root: string;
  const original = {
    mode: process.env.NEXI_SQLITE_LOCAL_ENABLED,
    d1: process.env.D1_RUNTIME_ENABLED,
    path: process.env.NEXI_LOCAL_SQLITE_PATH,
  };

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), 'nexi-provider-'));
    const filename = join(root, 'test.sqlite');
    new Database(filename).close();
    process.env.NEXI_LOCAL_SQLITE_PATH = filename;
    delete process.env.NEXI_SQLITE_LOCAL_ENABLED;
    delete process.env.D1_RUNTIME_ENABLED;
  });

  afterEach(() => {
    for (const [key, value] of Object.entries({
      NEXI_SQLITE_LOCAL_ENABLED: original.mode,
      D1_RUNTIME_ENABLED: original.d1,
      NEXI_LOCAL_SQLITE_PATH: original.path,
    })) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
    rmSync(root, { recursive: true, force: true });
  });

  async function initialize() {
    const module = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({ isGlobal: true, ignoreEnvFile: true }),
        SqlitePrismaModule,
      ],
    }).compile();
    await module.init();
    return module;
  }

  it('uses SQLite bridge without a remote opt-in', async () => {
    const module = await initialize();
    try {
      const bridge = module.get(SqliteBridgeService);
      expect(bridge).toBeInstanceOf(LocalSqliteBridgeService);
      expect(module.get(SqlitePrismaService).isEnabled()).toBe(true);
    } finally {
      await module.close();
    }
  });

  it('routes Nest bridge and Prisma to promoted SQLite when configured', async () => {
    process.env.NEXI_SQLITE_LOCAL_ENABLED = 'true';
    const module = await initialize();
    try {
      const bridge = module.get(SqliteBridgeService);
      expect(bridge).toBeInstanceOf(LocalSqliteBridgeService);
      expect(module.get(SqlitePrismaService).isEnabled()).toBe(true);
      expect(await module.get(SqlitePrismaService).isReady()).toBe(true);
    } finally {
      await module.close();
    }
  });
});
