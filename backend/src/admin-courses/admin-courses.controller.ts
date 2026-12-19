import { Body, Controller, Get, Param, Patch, Post, Put } from '@nestjs/common';
import { Roles, type UtilisateurSession } from '../auth/roles';
import { CurrentUser } from '../auth/user.decorator';
import { ZodValidationPipe } from '../validation/zod-validation.pipe';
import {
  type Arrivee,
  ArriveeSchema,
  type CourseModification,
  CourseModificationSchema,
  type CourseSaisie,
  CourseSaisieSchema,
  type Partants,
  PartantsSchema,
} from './admin-courses.schemas';
import { AdminCoursesService } from './admin-courses.service';

/**
 * Saisie des courses, des partants et des arrivées. Réservée aux opérateurs
 * et aux administrateurs (vérifié par la garde globale à chaque requête).
 */
@Controller('admin/courses')
@Roles('operator', 'admin')
export class AdminCoursesController {
  constructor(private readonly service: AdminCoursesService) {}

  @Get('referentiels')
  referentiels() {
    return this.service.referentiels();
  }

  @Get()
  liste() {
    return this.service.liste();
  }

  @Get(':id')
  detail(@Param('id') id: string) {
    return this.service.detail(id);
  }

  @Post()
  creer(@Body(new ZodValidationPipe(CourseSaisieSchema)) saisie: CourseSaisie) {
    return this.service.creer(saisie);
  }

  @Patch(':id')
  modifier(
    @Param('id') id: string,
    @Body(new ZodValidationPipe(CourseModificationSchema))
    saisie: CourseModification,
  ) {
    return this.service.modifier(id, saisie);
  }

  @Put(':id/partants')
  partants(
    @Param('id') id: string,
    @Body(new ZodValidationPipe(PartantsSchema)) saisie: Partants,
  ) {
    return this.service.enregistrerPartants(id, saisie);
  }

  @Put(':id/arrivee')
  arrivee(
    @Param('id') id: string,
    @Body(new ZodValidationPipe(ArriveeSchema)) saisie: Arrivee,
    @CurrentUser() utilisateur: UtilisateurSession,
  ) {
    return this.service.enregistrerArrivee(id, saisie, utilisateur.id);
  }
}
