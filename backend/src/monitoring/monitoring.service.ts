import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { monitorEventLoopDelay, type IntervalHistogram } from 'node:perf_hooks';
import { PrismaService } from '../prisma/prisma.service';
import { mesuresHttp, type ResumeHttp } from '../journal/mesures-http';
import {
  IndicateursService,
  type IndicateursMetier,
} from './indicateurs.service';

export type Gravite = 'attention' | 'critique';

export interface Alerte {
  code: string;
  gravite: Gravite;
  message: string;
  valeur: number | string | null;
  seuil: number | string;
}

export interface EtatSysteme {
  heure: string;
  processus: { uptimeS: number; memoireRssMo: number; boucleP99Ms: number };
  base: { ok: boolean; latenceMs: number | null };
  http: ResumeHttp;
  metier: IndicateursMetier | null;
}

/**
 * Seuils d'alerte. Valeurs par défaut fixées à partir des mesures de
 * référence (docs/EXPLOITATION.md), ajustables par variables d'environnement.
 */
export interface Seuils {
  latenceBaseMs: number;
  p95HttpMs: number;
  tauxErreurPct: number;
  requetesMinPourTaux: number;
  boucleP99Ms: number;
  memoireRssMo: number;
  sauvegardeAgeMaxH: number;
}

function nombre(env: string | undefined, defaut: number): number {
  const n = Number(env);
  return Number.isFinite(n) && n > 0 ? n : defaut;
}

export function seuilsDepuisEnv(env: NodeJS.ProcessEnv = process.env): Seuils {
  return {
    latenceBaseMs: nombre(env.SEUIL_LATENCE_BASE_MS, 250),
    p95HttpMs: nombre(env.SEUIL_P95_HTTP_MS, 1500),
    tauxErreurPct: nombre(env.SEUIL_TAUX_ERREUR_PCT, 5),
    requetesMinPourTaux: nombre(env.SEUIL_REQUETES_MIN, 20),
    boucleP99Ms: nombre(env.SEUIL_BOUCLE_P99_MS, 200),
    memoireRssMo: nombre(env.SEUIL_MEMOIRE_RSS_MO, 768),
    sauvegardeAgeMaxH: nombre(env.SEUIL_SAUVEGARDE_AGE_H, 26),
  };
}

/** Alertes dérivées de l'état : une alerte disparaît d'elle-même quand la cause est réglée. */
export function evaluerAlertes(e: EtatSysteme, s: Seuils): Alerte[] {
  const a: Alerte[] = [];
  const ajouter = (
    code: string,
    gravite: Gravite,
    message: string,
    valeur: Alerte['valeur'],
    seuil: Alerte['seuil'],
  ) => a.push({ code, gravite, message, valeur, seuil });

  if (!e.base.ok)
    ajouter(
      'BASE_INDISPONIBLE',
      'critique',
      'La base ne répond pas.',
      null,
      'réponse',
    );
  else if ((e.base.latenceMs ?? 0) > s.latenceBaseMs)
    ajouter(
      'BASE_LENTE',
      'attention',
      'La base répond lentement.',
      e.base.latenceMs,
      s.latenceBaseMs,
    );

  if (
    e.http.requetes >= s.requetesMinPourTaux &&
    e.http.tauxErreurPct > s.tauxErreurPct
  )
    ajouter(
      'ERREURS_HTTP',
      'critique',
      `Erreurs serveur sur ${e.http.fenetreMinutes} min.`,
      e.http.tauxErreurPct,
      s.tauxErreurPct,
    );
  if (e.http.p95Ms !== null && e.http.p95Ms > s.p95HttpMs)
    ajouter(
      'HTTP_LENT',
      'attention',
      'Temps de réponse élevé (p95).',
      e.http.p95Ms,
      s.p95HttpMs,
    );
  if (e.processus.boucleP99Ms > s.boucleP99Ms)
    ajouter(
      'BOUCLE_SATUREE',
      'attention',
      "Boucle d'événements saturée.",
      e.processus.boucleP99Ms,
      s.boucleP99Ms,
    );
  if (e.processus.memoireRssMo > s.memoireRssMo)
    ajouter(
      'MEMOIRE',
      'attention',
      'Mémoire du processus élevée.',
      e.processus.memoireRssMo,
      s.memoireRssMo,
    );

  const m = e.metier;
  if (m) {
    if (m.courses.arriveesIncoherentes > 0)
      ajouter(
        'ARRIVEES_INCOHERENTES',
        'critique',
        'Arrivées incohérentes à corriger avant publication.',
        m.courses.arriveesIncoherentes,
        0,
      );
    if (m.courses.resultatsEnRetard > 0)
      ajouter(
        'RESULTATS_EN_RETARD',
        'attention',
        'Courses passées depuis plus de 48 h sans arrivée.',
        m.courses.resultatsEnRetard,
        0,
      );
    if (m.ratings.enAttenteDeValidation > 0)
      ajouter(
        'RATINGS_EN_ATTENTE',
        'attention',
        'Ratings non validés depuis plus de 7 jours.',
        m.ratings.enAttenteDeValidation,
        0,
      );
    const sv = m.sauvegarde;
    if (!sv.configuree)
      ajouter(
        'SAUVEGARDE_NON_CONFIGUREE',
        'attention',
        "Aucun état de sauvegarde n'est suivi.",
        null,
        'SAUVEGARDE_ETAT_FICHIER',
      );
    else if (sv.reussie === false)
      ajouter(
        'SAUVEGARDE_ECHEC',
        'critique',
        'La dernière sauvegarde a échoué.',
        sv.derniere,
        'réussie',
      );
    else if (sv.ageHeures === null || sv.ageHeures > s.sauvegardeAgeMaxH)
      ajouter(
        'SAUVEGARDE_ANCIENNE',
        'critique',
        'Dernière sauvegarde trop ancienne.',
        sv.ageHeures,
        s.sauvegardeAgeMaxH,
      );
  } else {
    ajouter(
      'INDICATEURS_INDISPONIBLES',
      'critique',
      'Indicateurs métier illisibles.',
      null,
      'lecture',
    );
  }
  return a;
}

/** Supervision : uniquement des mesures réelles, aucune valeur simulée. */
@Injectable()
export class MonitoringService implements OnModuleDestroy {
  private readonly logger = new Logger(MonitoringService.name);
  private readonly boucle: IntervalHistogram = monitorEventLoopDelay({
    resolution: 20,
  });
  readonly seuils = seuilsDepuisEnv();

  constructor(
    private readonly prisma: PrismaService,
    private readonly indicateurs: IndicateursService,
  ) {
    this.boucle.enable();
  }

  onModuleDestroy() {
    this.boucle.disable();
  }

  async pingBase(
    delaiMs = 2000,
  ): Promise<{ ok: boolean; latenceMs: number | null }> {
    const debut = Date.now();
    let minuteur: NodeJS.Timeout | undefined;
    try {
      await Promise.race([
        this.prisma.$queryRaw`SELECT 1`,
        new Promise<never>((_, rejeter) => {
          minuteur = setTimeout(() => rejeter(new Error('délai')), delaiMs);
        }),
      ]);
      return { ok: true, latenceMs: Date.now() - debut };
    } catch {
      return { ok: false, latenceMs: null };
    } finally {
      clearTimeout(minuteur);
    }
  }

  async etat(): Promise<EtatSysteme> {
    const base = await this.pingBase();
    let metier: IndicateursMetier | null = null;
    if (base.ok) {
      try {
        metier = await this.indicateurs.lire();
      } catch (erreur) {
        this.logger.error(
          'Lecture des indicateurs métier impossible',
          erreur instanceof Error ? erreur.stack : String(erreur),
        );
      }
    }
    return {
      heure: new Date().toISOString(),
      processus: {
        uptimeS: Math.round(process.uptime()),
        memoireRssMo: Math.round(process.memoryUsage().rss / 1048576),
        boucleP99Ms: Math.round(this.boucle.percentile(99) / 1e6),
      },
      base,
      http: mesuresHttp.resume(),
      metier,
    };
  }

  async alertes(): Promise<{
    etat: EtatSysteme;
    alertes: Alerte[];
    statut: 'ok' | Gravite;
  }> {
    const etat = await this.etat();
    const alertes = evaluerAlertes(etat, this.seuils);
    const statut = alertes.some((x) => x.gravite === 'critique')
      ? 'critique'
      : alertes.length
        ? 'attention'
        : 'ok';
    for (const x of alertes)
      this.logger.warn(`Alerte ${x.gravite} ${x.code} : ${x.message}`);
    return { etat, alertes, statut };
  }
}
