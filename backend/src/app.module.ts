import { ReferentielsModule } from './referentiels/referentiels.module';
import { PlanDuSiteModule } from './plan-du-site/plan-du-site.module';
import { ComptesModule } from './comptes/comptes.module';
import { AdminCoursesModule } from './admin-courses/admin-courses.module';
import { Module, type Type } from '@nestjs/common';
import { RouterModule } from '@nestjs/core';
import { ConfigModule } from '@nestjs/config';
import { RemixModule } from './remix/remix.module';
import { AuthModule } from './auth/auth.module';
import { PrismaService } from './prisma/prisma.service';
import { DashboardModule } from './dashboard/dashboard.module';
import { HorsesModule } from './horses/horses.module';
import { RatingModule } from './rating/rating.module';
import { SecurityModule } from './security/security.module';
import { CacheModule } from './common/cache/cache.module';
import { CacheModule as AdvancedCacheModule } from './cache/cache.module';
import { HealthModule } from './health/health.module';
import { CoursesModule } from './courses/courses.module';
import { MonitoringModule } from './monitoring/monitoring.module';

import { ProfilsModule } from './profils/profils.module';

/**
 * Modules de l'API : leurs contrôleurs sont servis sous /api. Les pages du
 * site (RemixModule) restent à la racine, sans préfixe.
 */
const MODULES_API: Type[] = [
  AuthModule,
  DashboardModule,
  RatingModule,
  AdvancedCacheModule,
  HealthModule,
  CoursesModule,
  MonitoringModule,
  ProfilsModule,
  AdminCoursesModule,
  ReferentielsModule,
  ComptesModule,
  PlanDuSiteModule,
  HorsesModule,
];

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: '.env',
    }),
    SecurityModule,
    CacheModule,
    ...MODULES_API,
    RouterModule.register(
      MODULES_API.map((module) => ({ path: 'api', module })),
    ),
    // En dernier : sa route attrape-tout ne doit masquer aucune route de l'API.
    RemixModule,
  ],
  providers: [PrismaService],
})
export class AppModule {}
