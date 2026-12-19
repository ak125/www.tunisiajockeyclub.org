import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  Post,
  Req,
  Res,
  UnauthorizedException,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { z } from 'zod';
import { OuvertAvecMotDePasseProvisoire, Public } from './global-auth.guard';
import { AuthService } from './auth.service';
import type { UtilisateurSession } from './roles';

const identifiants = z.object({
  email: z.string().trim().toLowerCase().email().max(254),
  password: z.string().min(1).max(128),
});

/** Règle commune des mots de passe choisis (12 caractères au moins). */
export const NOUVEAU_MOT_DE_PASSE = z
  .string({ error: 'Nouveau mot de passe : obligatoire.' })
  .min(12, 'Nouveau mot de passe : 12 caractères au moins.')
  .max(128, 'Nouveau mot de passe : 128 caractères au plus.');

const changement = z.object({
  actuel: z
    .string({ error: 'Mot de passe actuel : obligatoire.' })
    .min(1, 'Mot de passe actuel : obligatoire.')
    .max(128),
  nouveau: NOUVEAU_MOT_DE_PASSE,
});

export const NOM_COOKIE_SESSION = 'tjc.sid';

/**
 * Seule autorité de connexion du site. La session vit dans Redis
 * (révocable, expirante) ; le cookie ne porte que son identifiant.
 */
@Controller('auth')
export class AuthApiController {
  constructor(private readonly auth: AuthService) {}

  @Public()
  @Post('login')
  @HttpCode(200)
  async login(@Body() corps: unknown, @Req() req: Request) {
    const saisie = identifiants.safeParse(corps);
    const user = saisie.success
      ? await this.auth.verifierIdentifiants(
          saisie.data.email,
          saisie.data.password,
        )
      : null;
    // Message unique : ne dit pas si l'email existe.
    if (!user) throw new UnauthorizedException('Identifiants invalides');

    // Passport 0.7 régénère l'identifiant de session à la connexion
    // (anti-fixation) et à la déconnexion.
    await new Promise<void>((ok, ko) =>
      req.login(user, (err) => (err ? ko(err) : ok())),
    );
    return { user };
  }

  @Public()
  @Post('logout')
  @HttpCode(200)
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    await new Promise<void>((ok) => req.logout(() => ok()));
    await new Promise<void>((ok) => req.session.destroy(() => ok()));
    res.clearCookie(NOM_COOKIE_SESSION, { path: '/' });
    return { ok: true };
  }

  /**
   * Changement de son mot de passe. Les autres sessions du compte sont
   * fermées ; celle-ci est rouverte (nouvel identifiant de session).
   */
  @OuvertAvecMotDePasseProvisoire()
  @Post('mot-de-passe')
  @HttpCode(200)
  async changerMotDePasse(@Body() corps: unknown, @Req() req: Request) {
    const saisie = changement.safeParse(corps);
    if (!saisie.success) {
      const erreurs = saisie.error.issues.map((i) => i.message);
      throw new BadRequestException({
        message: erreurs[0],
        erreurs,
        statusCode: 400,
      });
    }
    const moi = req.user as UtilisateurSession;
    await this.auth.changerMotDePasse(
      moi.id,
      saisie.data.actuel,
      saisie.data.nouveau,
    );
    const user = await this.auth.utilisateurActif(moi.id, Date.now());
    if (!user) throw new UnauthorizedException('Authentification requise');
    await new Promise<void>((ok, ko) =>
      req.login(user, (err) => (err ? ko(err) : ok())),
    );
    return { user };
  }

  /** Utilisateur connecté, relu en base. 401 sinon. */
  @OuvertAvecMotDePasseProvisoire()
  @Get('moi')
  moi(@Req() req: Request) {
    return { user: req.user as UtilisateurSession };
  }
}
