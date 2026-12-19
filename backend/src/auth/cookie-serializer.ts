import { Injectable } from '@nestjs/common';
import { PassportSerializer } from '@nestjs/passport';
import { AuthService } from './auth.service';
import type { UtilisateurSession } from './roles';

/**
 * La session (Redis) ne garde que l'identifiant. L'utilisateur est relu en
 * base à chaque requête : un changement de rôle ou une désactivation
 * s'applique immédiatement.
 */
@Injectable()
export class CookieSerializer extends PassportSerializer {
  constructor(private readonly auth: AuthService) {
    super();
  }

  serializeUser(
    user: UtilisateurSession,
    done: (err: unknown, id?: { id: string }) => void,
  ) {
    done(null, { id: user.id });
  }

  deserializeUser(
    payload: { id?: string } | null,
    done: (err: unknown, user?: UtilisateurSession | false) => void,
  ) {
    if (!payload?.id) return done(null, false);
    this.auth
      .utilisateurActif(payload.id)
      .then((user) => done(null, user ?? false))
      .catch((err) => done(err));
  }
}
