import type { Request, Response } from 'express';
import { NOM_COOKIE_SESSION } from '../auth/auth-api.controller';

/** La réponse pose-t-elle déjà le cookie de session (nouveau ou effacé) ? */
export function poseCookieSession(res: Pick<Response, 'getHeader'>): boolean {
  const v = res.getHeader('set-cookie');
  const liste = Array.isArray(v) ? v : typeof v === 'string' ? [v] : [];
  return liste.some((c) => c.startsWith(`${NOM_COOKIE_SESSION}=`));
}

/**
 * Une page qui ouvre, rouvre ou ferme la session le fait par un appel à
 * l'API, dont elle recopie le cookie dans sa réponse. La session de la
 * requête de page elle-même (renouvelée à chaque requête, `rolling`) ne doit
 * alors pas poser son propre cookie par-dessus : sinon l'ancien identifiant
 * revient en dernier et l'emporte (ex. après un changement de mot de passe).
 *
 * À installer après le middleware de session : ce gardien s'exécute avant
 * le sien, au moment d'écrire les en-têtes, et retire la session de la
 * requête ; express-session n'écrit alors ni cookie ni session.
 */
export function laisserLeCookieDeLaPage(req: Request, res: Response) {
  const writeHead = res.writeHead;
  res.writeHead = function (this: Response, ...args: unknown[]) {
    if (poseCookieSession(res)) Reflect.deleteProperty(req, 'session');
    return (writeHead as (...a: unknown[]) => Response).apply(this, args);
  } as Response['writeHead'];
}
