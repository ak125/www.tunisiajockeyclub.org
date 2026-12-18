import { Module } from '@nestjs/common';
import { CoursesController } from './courses.controller';
import { CoursesService } from './courses.service';
import { CoursesServiceDirect } from './courses-direct.service';
import { PrismaService } from '../prisma/prisma.service';
import { SupabaseService } from '../supabase/supabase.service';
import { SupabaseRestService } from '../supabase/supabase-rest.service';
import { CacheModule } from '../common/cache/cache.module';
import { CacheModule as AdvancedCacheModule } from '../cache/cache.module';

@Module({
  imports: [CacheModule, AdvancedCacheModule],
  controllers: [CoursesController],
  providers: [
    CoursesService,
    CoursesServiceDirect,
    PrismaService,
    SupabaseService,
    SupabaseRestService,
  ],
  exports: [CoursesService, CoursesServiceDirect],
})
export class CoursesModule {}
