import { Module, Global } from '@nestjs/common';
import { ThrottlerModule, ThrottlerGuard } from '@nestjs/throttler';
import { APP_GUARD } from '@nestjs/core';
import { SecurityService } from './security.service';
import { SecurityController } from './security.controller';
import { EncryptionService } from './encryption.service';
import { AuditService } from './audit.service';

const ROUTES_CONNEXION =
  /\/(login|signin|register|inscription|connexion)(\/|$|\?)/i;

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

@Global()
@Module({
  imports: [
    ThrottlerModule.forRoot({
      skipIf: (context) => estAppelInterne(context.switchToHttp().getRequest()),
      throttlers: [
        {
          name: 'short',
          ttl: 1000, // 1 second
          limit: 10, // limit each IP to 10 requests per second
        },
        {
          name: 'medium',
          ttl: 60 * 1000, // 1 minute
          limit: 100, // limit each IP to 100 requests per minute
        },
        {
          name: 'long',
          ttl: 15 * 60 * 1000, // 15 minutes
          limit: 1000, // limit each IP to 1000 requests per 15 minutes
        },
        {
          name: 'auth',
          ttl:
            process.env.NODE_ENV === 'development' ? 60 * 1000 : 15 * 60 * 1000,
          limit: process.env.NODE_ENV === 'development' ? 50 : 5,
          // Limite stricte réservée aux tentatives de connexion : sans ce filtre,
          // elle s'appliquait à toutes les pages (5 pages par 15 minutes).
          skipIf: (context) =>
            !estTentativeConnexion(context.switchToHttp().getRequest()),
        },
      ],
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
