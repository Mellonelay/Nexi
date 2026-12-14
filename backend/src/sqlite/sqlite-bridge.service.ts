import { Injectable } from '@nestjs/common';

export type SqliteBridgeResult<T> = {
  results: T[];
  meta?: Record<string, unknown>;
};

export type SqliteBridgeParameter = string | number | boolean | null;

export type SqliteBridgeBatchStatement = {
  sql: string;
  params?: SqliteBridgeParameter[];
};

export type SqliteBridgeBatchResult = {
  results: Array<{
    success?: boolean;
    meta?: Record<string, unknown>;
    results?: unknown[];
  }>;
  meta?: Record<string, unknown>;
};

/** Injection token for the local SQLite bridge implementation. */
@Injectable()
export abstract class SqliteBridgeService {
  abstract isEnabled(): boolean;
  abstract health(): Promise<boolean>;
  abstract select<T>(sql: string, params?: Array<string | number | null>): Promise<SqliteBridgeResult<T>>;
  abstract batch(statements: SqliteBridgeBatchStatement[]): Promise<SqliteBridgeBatchResult>;
}
