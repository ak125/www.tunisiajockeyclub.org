import {
  Body,
  Controller,
  Get,
  NotFoundException,
  Param,
  Patch,
  Post,
  type PipeTransform,
} from '@nestjs/common';
import { Roles } from '../auth/roles';
import { TYPES, type TypeReferentiel } from './referentiels.schemas';
import { ReferentielsService } from './referentiels.service';

/** Type de référentiel de l'adresse ; inconnu → 404. */
export class TypePipe implements PipeTransform<string, TypeReferentiel> {
  transform(valeur: string): TypeReferentiel {
    if (!(TYPES as readonly string[]).includes(valeur)) {
      throw new NotFoundException('Référentiel inconnu');
    }
    return valeur as TypeReferentiel;
  }
}

/**
 * Saisie des référentiels (hippodromes, chevaux, jockeys, entraîneurs,
 * propriétaires). Réservée aux opérateurs et aux administrateurs. Le corps
 * est validé par le service, selon le type.
 */
@Controller('admin/referentiels')
@Roles('operator', 'admin')
export class ReferentielsController {
  constructor(private readonly service: ReferentielsService) {}

  @Get(':type')
  liste(@Param('type', TypePipe) type: TypeReferentiel) {
    return this.service.liste(type);
  }

  @Get(':type/:id')
  fiche(
    @Param('type', TypePipe) type: TypeReferentiel,
    @Param('id') id: string,
  ) {
    return this.service.fiche(type, id);
  }

  @Post(':type')
  creer(
    @Param('type', TypePipe) type: TypeReferentiel,
    @Body() corps: unknown,
  ) {
    return this.service.creer(type, corps);
  }

  @Patch(':type/:id')
  modifier(
    @Param('type', TypePipe) type: TypeReferentiel,
    @Param('id') id: string,
    @Body() corps: unknown,
  ) {
    return this.service.modifier(type, id, corps);
  }
}
