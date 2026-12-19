import { ReferentielsModule } from './referentiels/referentiels.module';
import { ComptesModule } from './comptes/comptes.module';
import { AdminCoursesModule } from './admin-courses/admin-courses.module';
import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { RemixModule } from './remix/remix.module';
import { AuthModule } from './auth/auth.module';
import { PrismaService } from './prisma/prisma.service';
import { DashboardModule } from './dashboard/dashboard.module';
import { HorsesController } from './horses/horses.controller';
import { RatingModule } from './rating/rating.module';
import { SecurityModule } from './security/security.module';
import { CacheModule } from './common/cache/cache.module';
import { CacheModule as AdvancedCacheModule } from './cache/cache.module';
import { ValidationModule } from './validation/validation.module';
import { HealthModule } from './health/health.module';
import { CoursesModule } from './courses/courses.module';
import { EventsModule } from './events/events.module';
import { MonitoringModule } from './monitoring/monitoring.module';

import { ProfilsModule } from './profils/profils.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: '.env',
    }),
    RemixModule,
    AuthModule,
    DashboardModule,
    RatingModule,
    SecurityModule,
    CacheModule,
    AdvancedCacheModule,
    ValidationModule,
    HealthModule,
    CoursesModule,
    EventsModule,
    MonitoringModule,
    ProfilsModule,
    AdminCoursesModule,
    ReferentielsModule,
    ComptesModule,
  ],
  controllers: [HorsesController],
  providers: [PrismaService],
})
export class AppModule {}
