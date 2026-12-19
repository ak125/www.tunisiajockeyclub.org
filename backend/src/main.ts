import 'reflect-metadata';
import 'dotenv/config';
import { getPublicDir, startDevServer } from '@fafa/frontend';
import { NestFactory, Reflector } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module';
import { Logger, RequestMethod } from '@nestjs/common';

import RedisStore from 'connect-redis';
import session from 'express-session';
import Redis from 'ioredis';
import passport from 'passport';
import helmet from 'helmet';
import compression from 'compression';
import { urlencoded, json } from 'body-parser';
import { HttpExceptionFilter } from './auth/exception.filter';
import { BaseIndisponibleFilter } from './auth/base-indisponible.filter';
import { GlobalAuthGuard } from './auth/global-auth.guard';
import { NOM_COOKIE_SESSION } from './auth/auth-api.controller';
import { origineAutorisee } from './security/origine';
import { SecurityService } from './security/security.service';
import { correlationRequetes, journal } from './journal/journal';
import { z } from 'zod';

// Messages de validation des champs en français dans toute l'API.
z.config(z.locales.fr());

const redisStoreFactory = RedisStore(session);
const logger = new Logger('Démarrage');

async function bootstrap() {
  try {
    const app = await NestFactory.create<NestExpressApplication>(AppModule, {
      bodyParser: false,
      bufferLogs: true,
    });
    app.useLogger(journal);
    // Premier middleware : chaque requête reçoit un identifiant de corrélation.
    app.use(correlationRequetes());
    // Compression (brotli ou gzip selon le navigateur) des pages, des données
    // et des fichiers statiques, quel que soit le reverse proxy placé devant.
    app.use(compression());

    await startDevServer(app);
    logger.log('Serveur de développement démarré.');

    const redisUrl = process.env.REDIS_URL || 'redis://localhost:6379';
    // Sans file d'attente hors ligne : si Redis tombe, les requêtes avec
    // session échouent tout de suite au lieu de rester bloquées.
    const redisClient = new Redis(redisUrl, {
      enableOfflineQueue: false,
      maxRetriesPerRequest: 1,
      connectTimeout: 2000,
    });

    redisClient.on('connect', () => logger.log('Redis connecté.'));
    redisClient.on('error', (err) =>
      logger.error(`Erreur Redis : ${err.message}`),
    );

    const redisStore = new redisStoreFactory({
      client: redisClient,
      ttl: 86400 * 30,
    });

    // Session middleware avec sécurité renforcée
    if (!process.env.SESSION_SECRET || process.env.SESSION_SECRET === '123') {
      logger.error(
        'SESSION_SECRET absent ou égal à la valeur par défaut : démarrage refusé.',
      );
      process.exit(1);
    }

    const isProduction = process.env.NODE_ENV === 'production';

    app.use(
      session({
        name: NOM_COOKIE_SESSION,
        store: redisStore,
        secret: process.env.SESSION_SECRET,
        resave: false,
        saveUninitialized: false,
        rolling: true, // Renouvelle la session à chaque requête
        cookie: {
          maxAge: 24 * 60 * 60 * 1000, // 24 heures au lieu de 30 jours
          httpOnly: true,
          secure: isProduction, // HTTPS uniquement en production
          sameSite: isProduction ? 'strict' : 'lax', // Plus strict en production
        },
      }),
    );
    logger.log('Middleware de session initialisé.');

    // Middleware de sécurité avec Helmet
    const securityService = app.get(SecurityService);
    const securityHeaders = securityService.getSecurityHeaders();

    app.use(
      helmet({
        contentSecurityPolicy: {
          directives: {
            defaultSrc: ["'self'"],
            scriptSrc: ["'self'", "'unsafe-inline'"],
            styleSrc: [
              "'self'",
              "'unsafe-inline'",
              'https://fonts.googleapis.com',
            ],
            fontSrc: ["'self'", 'https://fonts.gstatic.com'],
            imgSrc: ["'self'", 'data:', 'https:'],
            connectSrc: ["'self'"],
            frameAncestors: ["'none'"],
            baseUri: ["'self'"],
            formAction: ["'self'"],
          },
        },
        hsts: isProduction
          ? {
              maxAge: 31536000,
              includeSubDomains: true,
              preload: true,
            }
          : false,
      }),
    );

    // Ajouter les headers de sécurité personnalisés
    app.use((req: any, res: any, next: any) => {
      Object.entries(securityHeaders).forEach(([key, value]) => {
        res.setHeader(key, value);
      });
      next();
    });

    logger.log('Middlewares de sécurité initialisés.');
    app.useStaticAssets(getPublicDir(), {
      immutable: true,
      maxAge: '1y',
      index: false,
    });
    logger.log('Assets statiques configurés.');

    app.useGlobalFilters(
      new BaseIndisponibleFilter(),
      new HttpExceptionFilter(),
    );

    // Activation du guard global d'authentification
    const reflector = app.get(Reflector);
    app.useGlobalGuards(new GlobalAuthGuard(reflector));

    app.use(passport.initialize());
    app.use(passport.session());
    app.use(origineAutorisee());

    // Configuration du préfixe global pour les APIs
    app.setGlobalPrefix('api', {
      exclude: [
        { path: '/', method: RequestMethod.ALL },
        { path: '/*', method: RequestMethod.ALL },
        { path: '/dashboard*', method: RequestMethod.ALL },
        { path: '/static*', method: RequestMethod.ALL },
        { path: '/_remix*', method: RequestMethod.ALL },
        { path: '/assets*', method: RequestMethod.ALL },
        { path: 'favicon.ico', method: RequestMethod.GET },
        { path: 'robots.txt', method: RequestMethod.GET },
      ],
    });

    // Configuration body-parser pour tous les endpoints API
    app.use('/api', json({ limit: '10mb' }));
    app.use('/api', urlencoded({ extended: true, limit: '10mb' }));

    logger.log('Passport et body-parser initialisés.');

    app.set('trust proxy', 1);

    const selectedPort = process.env.PORT || 3000;
    logger.log(`Démarrage du serveur sur le port ${selectedPort}...`);

    // Arrêt propre sur SIGTERM (docker stop) : Nest ferme ses modules,
    // puis la connexion Redis des sessions.
    app.enableShutdownHooks();
    process.once('SIGTERM', () => {
      redisClient.quit().catch(() => redisClient.disconnect());
    });

    await app.listen(selectedPort);
    logger.log(`Serveur opérationnel sur http://localhost:${selectedPort}`);
  } catch (error) {
    logger.error(
      'Échec du démarrage du serveur',
      error instanceof Error ? error.stack : String(error),
    );
    process.exit(1);
  }
}

bootstrap();
