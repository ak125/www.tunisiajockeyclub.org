import { Module } from '@nestjs/common';
import { DashboardController } from './dashboard.controller';
import { TableauDeBordService } from './tableau-de-bord.service';
import { PrismaService } from '../prisma/prisma.service';
import { RatingService } from '../rating/rating-simple.service';

@Module({
  controllers: [DashboardController],
  providers: [PrismaService, RatingService, TableauDeBordService],
})
export class DashboardModule {}
