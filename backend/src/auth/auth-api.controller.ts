import {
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
import { Public } from './global-auth.guard';
import { AuthService } from './auth.service';
import type { UtilisateurSession } from './roles';

const identifiants = z.object({
  email: z.string().trim().toLowerCase().email().max(254),
  password: z.string().min(1).max(128),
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

  /** Utilisateur connecté, relu en base. 401 sinon. */
  @Get('moi')
  moi(@Req() req: Request) {
    return { user: req.user as UtilisateurSession };
  }
}
