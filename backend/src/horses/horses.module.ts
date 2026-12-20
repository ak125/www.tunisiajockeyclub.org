import { Module } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { HorsesController } from './horses.controller';

@Module({
  controllers: [HorsesController],
  providers: [PrismaService],
})
export class HorsesModule {}
