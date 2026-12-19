import { Module, Global, type ExecutionContext } from '@nestjs/common';
import { ThrottlerModule, ThrottlerGuard } from '@nestjs/throttler';
import { APP_GUARD } from '@nestjs/core';
import { SecurityService } from './security.service';
import { SecurityController } from './security.controller';
import { EncryptionService } from './encryption.service';
import { AuditService } from './audit.service';

const ROUTES_CONNEXION =
  /\/(login|signin|register|inscription|connexion|mot-de-passe)(\/|$|\?)/i;

export function estTentativeConnexion(req: {
  method?: string;
  url?: string;
}): boolean {
  return req.method === 'POST' && ROUTES_CONNEXION.test(req.url ?? '');
}

const BOUCLE_LOCALE = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1']);

/**
 * Appel interne du rendu (frontend) vers l'API, dans le même processus :
 * il vient de la boucle locale sans en-tête X-Forwarded-For. Le visiteur a
 * déjà été compté sur sa propre requête ; sans cette exemption, tous les
 * visiteurs partageraient le compteur de l'adresse 127.0.0.1.
 * Le reverse proxy de production ajoute toujours X-Forwarded-For.
 */
export function estAppelInterne(req: {
  headers?: Record<string, unknown>;
  socket?: { remoteAddress?: string };
}): boolean {
  return (
    !req.headers?.['x-forwarded-for'] &&
    BOUCLE_LOCALE.has(req.socket?.remoteAddress ?? '')
  );
}

/** Lecture : GET et HEAD (pages, données de navigation, API en lecture). */
export function estLecture(req: { method?: string }): boolean {
  return req.method === 'GET' || req.method === 'HEAD';
}

/**
 * Limites par adresse IP (vue à travers le reverse proxy, `trust proxy`).
 * Beaucoup de visiteurs mobiles partagent une même adresse publique (NAT
 * d'opérateur) : les limites visent l'abus, pas la navigation normale.
 * Une page rendue côté serveur compte une seule fois (ses appels internes
 * à l'API sont exemptés) ; les fichiers statiques ne sont pas comptés.
 * L'ancienne limite de 10 requêtes par seconde bloquait déjà un visiteur
 * seul qui ouvrait quelques pages rapidement.
 */
export const LIMITES = [
  {
    name: 'lecture',
    ttl: 60_000,
    limit: 600,
    skipIf: (context: ExecutionContext) =>
      !estLecture(context.switchToHttp().getRequest()),
  },
  {
    name: 'ecriture',
    ttl: 60_000,
    limit: 120,
    skipIf: (context: ExecutionContext) =>
      estLecture(context.switchToHttp().getRequest()),
  },
  {
    // Tentatives de connexion : le seul compteur strict, contre la recherche
    // de mots de passe. 20 et non 5, pour ne pas bloquer tous les visiteurs
    // derrière une même adresse d'opérateur.
    name: 'connexion',
    ttl: 15 * 60_000,
    limit: process.env.NODE_ENV === 'development' ? 200 : 20,
    skipIf: (context: ExecutionContext) =>
      !estTentativeConnexion(context.switchToHttp().getRequest()),
  },
];

@Global()
@Module({
  imports: [
    ThrottlerModule.forRoot({
      skipIf: (context) => estAppelInterne(context.switchToHttp().getRequest()),
      throttlers: LIMITES,
    }),
  ],
  providers: [
    SecurityService,
    EncryptionService,
    AuditService,
    {
      provide: APP_GUARD,
      useClass: ThrottlerGuard,
    },
  ],
  controllers: [SecurityController],
  exports: [SecurityService, EncryptionService, AuditService],
})
export class SecurityModule {}
