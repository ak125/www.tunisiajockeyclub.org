import { Injectable } from '@nestjs/common';
import { PassportSerializer } from '@nestjs/passport';
import { AuthService } from './auth.service';
import type { UtilisateurSession } from './roles';

/**
 * La session (Redis) ne garde que l'identifiant et la date d'ouverture.
 * L'utilisateur est relu en base à chaque requête : un changement de rôle,
 * une désactivation ou un nouveau mot de passe s'applique immédiatement.
 */
@Injectable()
export class CookieSerializer extends PassportSerializer {
  constructor(private readonly auth: AuthService) {
    super();
  }

  serializeUser(
    user: UtilisateurSession,
    done: (err: unknown, id?: { id: string; ouverteLe: number }) => void,
  ) {
    // Date d'ouverture : une session antérieure au dernier changement de mot
    // de passe est refusée (AuthService.utilisateurActif).
    done(null, { id: user.id, ouverteLe: Date.now() });
  }

  deserializeUser(
    payload: { id?: string; ouverteLe?: number } | null,
    done: (err: unknown, user?: UtilisateurSession | false) => void,
  ) {
    if (!payload?.id) return done(null, false);
    this.auth
      .utilisateurActif(payload.id, payload.ouverteLe ?? 0)
      .then((user) => done(null, user ?? false))
      .catch((err) => done(err));
  }
}
