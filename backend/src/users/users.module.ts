import { forwardRef, Global, Module } from '@nestjs/common';
import { UsersService } from './users.service';
import { WalletModule } from '../wallet/wallet.module';
import { SqlitePrismaModule } from '../sqlite/sqlite-prisma.module';

@Global()
@Module({
  imports: [forwardRef(() => WalletModule), SqlitePrismaModule],
  providers: [UsersService],
  exports: [UsersService],
})
export class UsersModule {}
