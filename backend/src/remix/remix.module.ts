import { Module } from '@nestjs/common';
import { RemixController } from './remix.controller';
import { RemixService } from './remix.service';
import { AuthModule } from '../auth/auth.module';
import { PrismaModule } from '../prisma/prisma.module';

@Module({
  imports: [AuthModule, PrismaModule],
  controllers: [RemixController],
  providers: [RemixService],
  exports: [RemixService],
})
export class RemixModule {}
