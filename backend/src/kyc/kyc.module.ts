import { Module } from '@nestjs/common';
import { KycService } from './kyc.service';
import { KycController } from './kyc.controller';
import { KycEvidenceStorageService } from './kyc-evidence-storage.service';
import { AuthModule } from '../auth/auth.module';
import { SqlitePrismaModule } from '../sqlite/sqlite-prisma.module';

@Module({
  imports: [SqlitePrismaModule, AuthModule],
  providers: [KycService, KycEvidenceStorageService],
  controllers: [KycController],
  exports: [KycService],
})
export class KycModule {}
