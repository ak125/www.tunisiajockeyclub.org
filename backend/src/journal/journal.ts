import { AsyncLocalStorage } from 'node:async_hooks';
import { randomUUID } from 'node:crypto';
import type { LoggerService } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';
import { MesuresHttp, mesuresHttp } from './mesures-http';

/**
 * Journal applicatif.
 *
 * - Production : une ligne JSON par événement (niveau, heure, contexte,
 *   message, identifiant de requête), lisible par `docker logs` et tout
 *   collecteur.
 * - Développement : texte lisible.
 * - Aucune donnée personnelle : les adresses e-mail sont masquées dans tous
 *   les messages, les adresses IP et les paramètres d'URL ne sont jamais
 *   journalisés.
 */

interface ContexteRequete {
  requeteId: string;
}

const contexte = new AsyncLocalStorage<ContexteRequete>();

const EMAIL = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
const ID_ENTRANT = /^[A-Za-z0-9-]{8,64}$/;

/** Remplace toute adresse e-mail par [email]. */
export function masquer(texte: string): string {
  return texte.replace(EMAIL, '[email]');
}

/** Identifiant de la requête en cours, s'il y en a une. */
export function requeteCourante(): string | undefined {
  return contexte.getStore()?.requeteId;
}

/** Exécute `fn` rattaché à une référence technique (import, calcul, tâche). */
export function avecReference<T>(reference: string, fn: () => T): T {
  return contexte.run({ requeteId: reference }, fn);
}

function enTexte(valeur: unknown): string {
  if (valeur instanceof Error) return valeur.stack ?? valeur.message;
  if (typeof valeur === 'string') return valeur;
  try {
    return JSON.stringify(valeur);
  } catch {
    return String(valeur);
  }
}

type Niveau = 'error' | 'warn' | 'info' | 'debug';

interface Sortie {
  niveau: Niveau;
  message: string;
  contexte?: string;
  /** Champs techniques supplémentaires (statut, durée, référence...). */
  champs?: Record<string, unknown>;
}

export class Journal implements LoggerService {
  constructor(
    private readonly format: 'json' | 'texte' = process.env.NODE_ENV ===
    'production'
      ? 'json'
      : 'texte',
    private readonly ecrire: (ligne: string, niveau: Niveau) => void = (
      ligne,
      niveau,
    ) =>
      (niveau === 'error' || niveau === 'warn'
        ? process.stderr
        : process.stdout
      ).write(ligne + '\n'),
    private readonly debugActif = process.env.NODE_ENV !== 'production',
  ) {}

  log(message: unknown, ...params: unknown[]) {
    this.emettre('info', message, params);
  }
  error(message: unknown, ...params: unknown[]) {
    this.emettre('error', message, params);
  }
  warn(message: unknown, ...params: unknown[]) {
    this.emettre('warn', message, params);
  }
  debug(message: unknown, ...params: unknown[]) {
    if (this.debugActif) this.emettre('debug', message, params);
  }
  verbose(message: unknown, ...params: unknown[]) {
    if (this.debugActif) this.emettre('debug', message, params);
  }
  /** Événement structuré avec des champs techniques (jamais de données personnelles). */
  evenement(
    niveau: Niveau,
    message: string,
    champs: Record<string, unknown>,
    contexteNom?: string,
  ) {
    this.sortir({ niveau, message, contexte: contexteNom, champs });
  }

  private emettre(niveau: Niveau, message: unknown, params: unknown[]) {
    // Convention Nest : le dernier paramètre texte est le contexte.
    const contexteNom =
      params.length && typeof params[params.length - 1] === 'string'
        ? (params.pop() as string)
        : undefined;
    const details = params.map(enTexte).filter(Boolean);
    this.sortir({
      niveau,
      contexte: contexteNom,
      message: [enTexte(message), ...details].join(' '),
    });
  }

  private sortir({ niveau, message, contexte: ctx, champs = {} }: Sortie) {
    const { requeteId: idChamps, ...reste } = champs;
    const requeteId =
      typeof idChamps === 'string' ? idChamps : requeteCourante();
    const heure = new Date().toISOString();
    if (this.format === 'json') {
      const ligne = {
        niveau,
        heure,
        contexte: ctx,
        message,
        requeteId,
        ...reste,
      };
      this.ecrire(masquer(JSON.stringify(ligne)), niveau);
      return;
    }
    const extra = Object.keys(reste).length ? ' ' + JSON.stringify(reste) : '';
    this.ecrire(
      masquer(
        `${heure} ${niveau.toUpperCase().padEnd(5)} ${ctx ? `[${ctx}] ` : ''}${message}${requeteId ? ` (req ${requeteId})` : ''}${extra}`,
      ),
      niveau,
    );
  }
}

export const journal = new Journal();

/**
 * Middleware : rattache un identifiant à chaque requête (repris de
 * `X-Request-Id` s'il est sûr, sinon généré), le renvoie dans la réponse et
 * journalise méthode, chemin sans paramètres, statut et durée.
 */
export function correlationRequetes(
  j: Journal = journal,
  mesures: MesuresHttp = mesuresHttp,
) {
  return (req: Request, res: Response, next: NextFunction) => {
    const entrant = req.headers['x-request-id'];
    const requeteId =
      typeof entrant === 'string' && ID_ENTRANT.test(entrant)
        ? entrant
        : randomUUID();
    res.setHeader('X-Request-Id', requeteId);
    const debut = process.hrtime.bigint();
    res.on('finish', () => {
      const dureeMs = Number(process.hrtime.bigint() - debut) / 1e6;
      const chemin = (req.originalUrl || req.url).split('?')[0] ?? '';
      // Les fichiers statiques et les sondes ne sont ni journalisés ni mesurés.
      if (
        /^\/(assets|build|favicon|api\/monitoring\/(live|ready))/.test(chemin)
      )
        return;
      mesures.enregistrer(res.statusCode, dureeMs);
      const niveau: Niveau =
        res.statusCode >= 500
          ? 'error'
          : res.statusCode >= 400
            ? 'warn'
            : 'info';
      j.evenement(
        niveau,
        'requête',
        {
          requeteId,
          methode: req.method,
          chemin,
          statut: res.statusCode,
          dureeMs: Math.round(dureeMs),
        },
        'HTTP',
      );
    });
    contexte.run({ requeteId }, next);
  };
}
