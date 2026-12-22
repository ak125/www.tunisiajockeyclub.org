import { All, Controller, Logger, Next, Req, Res } from '@nestjs/common';
import { createRequestHandler } from '@react-router/express';
import { NextFunction, Request, Response } from 'express';
import { Public } from '../auth/global-auth.guard';

@Controller()
export class RemixController {
  private readonly logger = new Logger(RemixController.name);

  @Public()
  @All('{*chemin}')
  async handler(
    @Req() request: Request,
    @Res() response: Response,
    @Next() next: NextFunction,
  ) {
    // Ignorer les routes API pour laisser NestJS les gérer
    if (request.path.startsWith('/api/')) {
      return next();
    }

    try {
      // Import dynamique pour éviter que le contrôleur ne se charge pas si le frontend a un problème
      const { getServerBuild } = await import('@fafa/frontend');
      const build = await getServerBuild();

      // Le contexte des loaders est créé par React Router (middleware de la
      // route racine) : la session vient des cookies Convex, pas de Nest.
      return createRequestHandler({ build })(request, response, next);
    } catch (error: unknown) {
      this.logger.error(
        'Erreur lors du chargement du frontend',
        error instanceof Error ? error.stack : String(error),
      );
      const errorMessage =
        error instanceof Error ? error.message : 'Erreur inconnue';
      response.status(500).json({
        error: 'Frontend non disponible',
        message:
          'Le serveur frontend ne peut pas être chargé. Vérifiez que le build frontend est correctement compilé.',
        details: errorMessage,
      });
    }
  }
}
