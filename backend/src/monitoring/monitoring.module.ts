import { Module } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { IndicateursService } from './indicateurs.service';
import { MonitoringController } from './monitoring.controller';
import { MonitoringService } from './monitoring.service';

@Module({
  providers: [MonitoringService, IndicateursService, PrismaService],
  controllers: [MonitoringController],
  exports: [MonitoringService],
})
export class MonitoringModule {}
