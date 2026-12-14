import { Global, Module } from '@nestjs/common';
import { SqliteFinancialCommandGateway } from './sqlite-financial-command.gateway';
import { SqlitePrismaService } from './sqlite-prisma.service';
import { SqliteBridgeModule } from './sqlite-bridge.module';

@Global()
@Module({
  imports: [SqliteBridgeModule],
  providers: [SqlitePrismaService, SqliteFinancialCommandGateway],
  exports: [SqlitePrismaService, SqliteFinancialCommandGateway],
})
export class SqlitePrismaModule {}
