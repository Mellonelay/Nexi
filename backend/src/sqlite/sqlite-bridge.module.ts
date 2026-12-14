import { Global, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { SqliteBridgeService } from './sqlite-bridge.service';
import { LocalSqliteBridgeService } from './local-sqlite-bridge.service';

/** SQLite provider for the shared transaction bridge. */
@Global()
@Module({
  providers: [{
    provide: SqliteBridgeService,
    inject: [ConfigService],
    useFactory: (config: ConfigService) => new LocalSqliteBridgeService(config),
  }],
  exports: [SqliteBridgeService],
})
export class SqliteBridgeModule {}
