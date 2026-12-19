import { Module } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { ReferentielsController } from './referentiels.controller';
import { ReferentielsService } from './referentiels.service';

@Module({
  controllers: [ReferentielsController],
  providers: [ReferentielsService, PrismaService],
})
export class ReferentielsModule {}
