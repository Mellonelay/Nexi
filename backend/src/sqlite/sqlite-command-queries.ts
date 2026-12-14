import type { SqliteBridgeService } from './sqlite-bridge.service';

type IdempotentCommandTable = 'AdminGovernanceCommand' | 'DepositClaim';

export async function findCommandByIdempotencyKey(
  bridge: SqliteBridgeService,
  table: IdempotentCommandTable,
  idempotencyKey: string,
): Promise<Record<string, unknown> | null> {
  const result = await bridge.select<Record<string, unknown>>(
    `SELECT * FROM "${table}" WHERE "idempotencyKey"=? LIMIT 1`,
    [idempotencyKey],
  );
  return result.results[0] ?? null;
}
