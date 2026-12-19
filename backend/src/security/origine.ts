import type { NextFunction, Request, Response } from 'express';

const METHODES_SURES = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * Protection contre les requêtes intersites (CSRF), en plus du cookie
 * SameSite. Une écriture venant d'un navigateur doit avoir pour origine le
 * site lui-même, ou une origine listée dans ORIGINES_AUTORISEES (séparées
 * par des virgules). Les appels serveur à serveur (sans en-tête Origin ni
 * Sec-Fetch-Site) restent possibles.
 */
export function origineAutorisee(
  autorisees: string[] = (process.env.ORIGINES_AUTORISEES ?? '')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean),
) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (METHODES_SURES.has(req.method)) return next();
    const origine = req.get('origin');
    const site = req.get('sec-fetch-site');
    if (!origine) {
      if (site && site !== 'same-origin' && site !== 'none') {
        return res
          .status(403)
          .json({ statusCode: 403, message: 'Origine refusée' });
      }
      return next();
    }
    const hote = req.get('x-forwarded-host') ?? req.get('host');
    let hoteOrigine: string;
    try {
      hoteOrigine = new URL(origine).host;
    } catch {
      return res
        .status(403)
        .json({ statusCode: 403, message: 'Origine refusée' });
    }
    if (hoteOrigine === hote || autorisees.includes(origine)) return next();
    return res
      .status(403)
      .json({ statusCode: 403, message: 'Origine refusée' });
  };
}
