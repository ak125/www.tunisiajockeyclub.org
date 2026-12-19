import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
} from '@nestjs/common';
import { Request, Response } from 'express';

@Catch(HttpException)
export class HttpExceptionFilter implements ExceptionFilter {
  catch(exception: HttpException, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();
    const status = exception.getStatus();

    // Erreurs du client (4xx) : on renvoie les messages destinés à
    // l'utilisateur (message, erreurs métier, erreurs de validation des
    // champs). Jamais de détail interne pour les erreurs serveur.
    const detail: Record<string, unknown> = {};
    if (status < 500) {
      const corps = exception.getResponse();
      if (typeof corps === 'string') detail.message = corps;
      else if (corps && typeof corps === 'object') {
        for (const cle of ['message', 'erreurs', 'errors'] as const) {
          if (cle in corps)
            detail[cle] = (corps as Record<string, unknown>)[cle];
        }
      }
    }

    response.status(status).json({
      statusCode: status,
      ...detail,
      timestamp: new Date().toISOString(),
      path: request.path,
    });
  }
}
