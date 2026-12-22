import { PlanDuSiteModule } from './plan-du-site/plan-du-site.module';
import { Module, type Type } from '@nestjs/common';
import { RouterModule } from '@nestjs/core';
import { ConfigModule } from '@nestjs/config';
import { RemixModule } from './remix/remix.module';
import { AuthModule } from './auth/auth.module';
import { PrismaService } from './prisma/prisma.service';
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
  RatingModule,
  AdvancedCacheModule,
  HealthModule,
  CoursesModule,
  MonitoringModule,
  ProfilsModule,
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
