import { Module } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AdminCoursesController } from './admin-courses.controller';
import { AdminCoursesService } from './admin-courses.service';

@Module({
  controllers: [AdminCoursesController],
  providers: [AdminCoursesService, PrismaService],
})
export class AdminCoursesModule {}
