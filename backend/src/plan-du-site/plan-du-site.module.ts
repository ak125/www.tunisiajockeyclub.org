import { Module } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { PlanDuSiteController } from './plan-du-site.controller';

@Module({
  controllers: [PlanDuSiteController],
  providers: [PrismaService],
})
export class PlanDuSiteModule {}
