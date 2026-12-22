/**
 * Serveur web du site (étape M5) : Express seul, sans NestJS, sans base
 * locale ni Redis. Toutes les données et les sessions sont dans Convex ; ce
 * serveur sert les pages React Router et porte la sécurité HTTP :
 *
 * - identifiant de corrélation et journal JSON sans donnée personnelle ;
 * - compression ;
 * - en-têtes de sécurité (CSP sans ressource tierce, HSTS en production) ;
 * - contrôle d'origine des écritures (CSRF, en plus du cookie SameSite) ;
 * - limites de débit par adresse IP, strictes sur les tentatives de connexion
 *   (Convex Auth limite aussi les échecs par compte) ;
 * - sondes /api/monitoring/live et /api/monitoring/ready (Convex joignable).
 */
import { createRequestHandler } from '@react-router/express';
import compression from 'compression';
import express, {
  type ErrorRequestHandler,
  type Express,
  type Request,
} from 'express';
import { rateLimit } from 'express-rate-limit';
import helmet from 'helmet';
import { correlationRequetes, journal } from './journal/journal';
import { origineAutorisee } from './security/origine';

const METHODES_LECTURE = new Set(['GET', 'HEAD', 'OPTIONS']);
const estLecture = (req: Request) => METHODES_LECTURE.has(req.method);
/** Formulaire de connexion (action React Router de /login). */
const estTentativeConnexion = (req: Request) =>
  req.method === 'POST' && req.path === '/login';

/** Ce que le serveur attend du frontend : les tests le remplacent. */
export interface Frontend {
  /** Fichiers statiques construits ; null en développement (Vite les sert). */
  dossierPublic: string | null;
  /** Middlewares de Vite en développement. */
  dev?: express.RequestHandler;
  /** Build serveur de React Router. */
  build: () => Promise<unknown>;
}

export interface OptionsServeur {
  frontend: Frontend;
  /** Adresse du déploiement Convex, pour la sonde de disponibilité. */
  convexUrl: string | undefined;
  production: boolean;
  fetch?: typeof fetch;
  /** Limites de débit (les tests les abaissent). */
  limites?: { lecture: number; ecriture: number; connexion: number };
}

/** Convex répond-il en moins de 2 s ? */
async function convexJoignable(url: string | undefined, f: typeof fetch) {
  if (!url) return false;
  try {
    const rep = await f(`${url.replace(/\/$/, '')}/version`, {
      signal: AbortSignal.timeout(2000),
    });
    return rep.ok;
  } catch {
    return false;
  }
}

export function creerServeur(o: OptionsServeur): Express {
  const f = o.fetch ?? globalThis.fetch;
  const limites = o.limites ?? {
    lecture: 600,
    ecriture: 120,
    connexion: o.production ? 20 : 200,
  };
  const app = express();
  app.disable('x-powered-by');
  // Derrière un seul reverse proxy (adresse du visiteur pour les limites).
  app.set('trust proxy', 1);

  app.use(correlationRequetes());
  app.use(compression());
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'", "'unsafe-inline'"],
          // Polices système uniquement : aucune ressource tierce.
          styleSrc: ["'self'", "'unsafe-inline'"],
          fontSrc: ["'self'"],
          imgSrc: ["'self'", 'data:', 'https:'],
          connectSrc: ["'self'"],
          frameAncestors: ["'none'"],
          baseUri: ["'self'"],
          formAction: ["'self'"],
          // Ne force pas https en développement (http://localhost).
          upgradeInsecureRequests: o.production ? [] : null,
        },
      },
      hsts: o.production
        ? { maxAge: 31536000, includeSubDomains: true, preload: true }
        : false,
      frameguard: { action: 'deny' },
      referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
    }),
  );
  app.use((_req, res, next) => {
    res.setHeader(
      'Permissions-Policy',
      'geolocation=(), camera=(), microphone=()',
    );
    next();
  });

  // Sondes : jamais limitées ni journalisées.
  app.get('/api/monitoring/live', (_req, res) => {
    res.json({ statut: 'ok', uptimeS: Math.round(process.uptime()) });
  });
  app.get('/api/monitoring/ready', async (_req, res) => {
    const ok = await convexJoignable(o.convexUrl, f);
    res
      .status(ok ? 200 : 503)
      .json({ statut: ok ? 'ok' : 'indisponible', convex: ok });
  });

  // Fichiers statiques construits : non limités, mis en cache un an.
  if (o.frontend.dossierPublic) {
    app.use(
      express.static(o.frontend.dossierPublic, {
        immutable: true,
        maxAge: '1y',
        index: false,
      }),
    );
  }
  if (o.frontend.dev) app.use(o.frontend.dev);

  const limite = (
    nom: string,
    windowMs: number,
    limit: number,
    applicable: (req: Request) => boolean,
  ) =>
    rateLimit({
      windowMs,
      limit,
      standardHeaders: 'draft-8',
      legacyHeaders: false,
      skip: (req) => !applicable(req),
      identifier: nom,
      handler: (_req, res) => {
        res
          .status(429)
          .type('text/plain')
          .send('Trop de requêtes : réessayez dans quelques minutes.');
      },
    });
  // Beaucoup de visiteurs mobiles partagent une adresse (NAT d'opérateur) :
  // les limites visent l'abus, pas la navigation normale.
  app.use(limite('lecture', 60_000, limites.lecture, estLecture));
  app.use(limite('ecriture', 60_000, limites.ecriture, (r) => !estLecture(r)));
  app.use(
    limite('connexion', 15 * 60_000, limites.connexion, estTentativeConnexion),
  );

  app.use(origineAutorisee());

  // Plus aucune API ici : toute adresse /api/* inconnue répond 404.
  app.use('/api', (_req, res) => {
    res.status(404).json({ statusCode: 404, message: 'Introuvable' });
  });

  app.all('/{*chemin}', async (req, res, next) => {
    try {
      const build = await o.frontend.build();
      return createRequestHandler({
        build: build as Parameters<typeof createRequestHandler>[0]['build'],
      })(req, res, next);
    } catch (e) {
      next(e);
    }
  });

  const erreurs: ErrorRequestHandler = (err, _req, res, next) => {
    journal.error(
      'Erreur non traitée',
      err instanceof Error ? (err.stack ?? err.message) : String(err),
      'Serveur',
    );
    // Réponse déjà commencée : Express coupe la connexion proprement.
    if (res.headersSent) return next(err);
    res.status(500).type('text/plain').send('Erreur interne du serveur.');
  };
  app.use(erreurs);
  return app;
}
