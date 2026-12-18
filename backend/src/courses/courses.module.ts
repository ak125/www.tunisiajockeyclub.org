import { Module } from '@nestjs/common';
import { CoursesController } from './courses.controller';
import { CoursesService } from './courses.service';
import { PrismaService } from '../prisma/prisma.service';
import { CacheModule } from '../common/cache/cache.module';
import { CacheModule as AdvancedCacheModule } from '../cache/cache.module';

@Module({
  imports: [CacheModule, AdvancedCacheModule],
  controllers: [CoursesController],
  providers: [CoursesService, PrismaService],
  exports: [CoursesService],
})
export class CoursesModule {}
