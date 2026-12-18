import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';

// Service IFHA simplifié et fonctionnel
import { IFHARatingService } from './ifha-rating-simple.service';
import { IFHARatingSimpleController } from './ifha-rating-simple.controller';
import { IFHACacheService } from './ifha-cache.service';
import { PerformanceMonitoringService } from './performance-monitoring.service';

// Modules anciens (compatibilité temporaire)
import { RatingService } from './rating-simple.service';
import { RatingController } from './rating-simple.controller';
import { PrismaService } from '../prisma/prisma.service';

/**
 * Module de rating IFHA simplifié et fonctionnel
 * - Version IFHA simplifiée qui compile et fonctionne
 * - Utilise seulement les champs existants du schéma
 * - Compatible avec la base de données actuelle
 */
@Module({
  imports: [PrismaModule],
  controllers: [
    // Contrôleur IFHA simplifié (fonctionne)
    IFHARatingSimpleController,
    // Anciens contrôleurs (compatibilité)
    RatingController,
  ],
  providers: [
    // Service IFHA simplifié (fonctionne)
    IFHARatingService,
    // Service de cache IFHA
    IFHACacheService,
    // Services de monitoring et performance
    PerformanceMonitoringService,
    // Anciens services (compatibilité)
    RatingService,
    PrismaService,
  ],
  exports: [
    // Nouveaux exports
    IFHARatingService,
    IFHACacheService,
    PerformanceMonitoringService,
    // Anciens exports
    RatingService,
  ],
})
export class RatingModule {}
