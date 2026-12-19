import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
} from '@nestjs/common';
import { Roles, type UtilisateurSession } from '../auth/roles';
import { CurrentUser } from '../auth/user.decorator';
import { ComptesService } from './comptes.service';

/** Gestion des comptes de connexion : administrateurs seulement. */
@Controller('admin/comptes')
@Roles('admin')
export class ComptesController {
  constructor(private readonly comptes: ComptesService) {}

  @Get()
  liste() {
    return this.comptes.liste();
  }

  @Get(':id')
  fiche(@Param('id') id: string) {
    return this.comptes.fiche(id);
  }

  @Post()
  creer(@CurrentUser() moi: UtilisateurSession, @Body() corps: unknown) {
    return this.comptes.creer(moi.id, corps);
  }

  @Patch(':id')
  modifier(
    @CurrentUser() moi: UtilisateurSession,
    @Param('id') id: string,
    @Body() corps: unknown,
  ) {
    return this.comptes.modifier(moi.id, id, corps);
  }

  @Post(':id/reinitialisation')
  @HttpCode(200)
  reinitialiser(
    @CurrentUser() moi: UtilisateurSession,
    @Param('id') id: string,
  ) {
    return this.comptes.reinitialiser(moi.id, id);
  }
}
