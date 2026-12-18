import { ArgumentsHost, Catch, ExceptionFilter, Logger } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type { Response } from 'express';

/** Codes Prisma qui signalent une base injoignable ou saturée. */
const CODES_INDISPONIBLE = new Set([
  'P1001',
  'P1002',
  'P1008',
  'P1017',
  'P2024',
]);

export function baseIndisponible(erreur: unknown): boolean {
  if (erreur instanceof Prisma.PrismaClientInitializationError) return true;
  if (erreur instanceof Prisma.PrismaClientRustPanicError) return true;
  if (erreur instanceof Prisma.PrismaClientKnownRequestError)
    return CODES_INDISPONIBLE.has(erreur.code);
  if (erreur instanceof Prisma.PrismaClientUnknownRequestError) {
    return /closed the connection|connection (refused|terminated|reset)|ECONNREFUSED|ECONNRESET/i.test(
      erreur.message,
    );
  }
  return false;
}

/**
 * Erreurs de base de données : 503 quand la base est injoignable (le client
 * peut réessayer), 500 sinon. Jamais de données de repli, jamais de détail
 * SQL dans la réponse.
 */
@Catch(
  Prisma.PrismaClientInitializationError,
  Prisma.PrismaClientKnownRequestError,
  Prisma.PrismaClientUnknownRequestError,
  Prisma.PrismaClientRustPanicError,
  Prisma.PrismaClientValidationError,
)
export class BaseIndisponibleFilter implements ExceptionFilter {
  private readonly logger = new Logger('Base');

  catch(erreur: Error, hote: ArgumentsHost) {
    const reponse = hote.switchToHttp().getResponse<Response>();
    const indisponible = baseIndisponible(erreur);
    this.logger.error(
      indisponible ? 'Base indisponible' : 'Erreur de base de données',
      erreur.message.split('\n').filter(Boolean).slice(-1)[0] ?? erreur.name,
    );
    const statut = indisponible ? 503 : 500;
    if (indisponible) reponse.setHeader('Retry-After', '30');
    reponse.status(statut).json({
      statusCode: statut,
      message: indisponible
        ? 'Service momentanément indisponible'
        : 'Erreur interne',
    });
  }
}
