import { Injectable } from '@nestjs/common';
import { readFile } from 'node:fs/promises';
import { PrismaService } from '../prisma/prisma.service';

const JOUR_MS = 24 * 60 * 60 * 1000;

export interface EtatSauvegarde {
  configuree: boolean;
  derniere: string | null;
  ageHeures: number | null;
  reussie: boolean | null;
  tailleOctets: number | null;
}

export interface IndicateursMetier {
  courses: {
    derniereCourse: string | null;
    prochaineCourse: string | null;
    aVenir30Jours: number;
    /** Courses passées depuis plus de 48 h sans arrivée saisie. */
    resultatsEnRetard: number;
    /** Courses dont l'arrivée est incohérente (places qui ne se suivent pas, plus d'arrivants que de partants). */
    arriveesIncoherentes: number;
  };
  ratings: {
    chevauxAvecRating: number;
    /** Ratings calculés non validés depuis plus de 7 jours. */
    enAttenteDeValidation: number;
  };
  sauvegarde: EtatSauvegarde;
}

function jour(d: Date | null | undefined): string | null {
  return d ? d.toISOString().slice(0, 10) : null;
}

/**
 * Indicateurs métier calculés à chaque lecture, directement sur la base.
 * L'état de la sauvegarde est lu dans le fichier écrit par
 * scripts/sauvegarde.sh (variable SAUVEGARDE_ETAT_FICHIER).
 */
@Injectable()
export class IndicateursService {
  constructor(private readonly prisma: PrismaService) {}

  async lire(maintenant = new Date()): Promise<IndicateursMetier> {
    const aujourdHui = new Date(jour(maintenant) + 'T00:00:00.000Z');
    const ilYa48h = new Date(maintenant.getTime() - 2 * JOUR_MS);
    const dans30j = new Date(aujourdHui.getTime() + 30 * JOUR_MS);
    const ilYa7j = new Date(maintenant.getTime() - 7 * JOUR_MS);

    const [
      derniere,
      prochaine,
      aVenir,
      enRetard,
      incoherentes,
      avecRating,
      enAttente,
      sauvegarde,
    ] = await Promise.all([
      this.prisma.race.findFirst({
        where: { raceDate: { lt: aujourdHui } },
        orderBy: { raceDate: 'desc' },
        select: { raceDate: true },
      }),
      this.prisma.race.findFirst({
        where: { raceDate: { gte: aujourdHui } },
        orderBy: { raceDate: 'asc' },
        select: { raceDate: true },
      }),
      this.prisma.race.count({
        where: { raceDate: { gte: aujourdHui, lt: dans30j } },
      }),
      this.prisma.race.count({
        where: {
          raceDate: { lt: ilYa48h },
          status: { not: 'cancelled' },
          raceResults: { none: {} },
        },
      }),
      this.arriveesIncoherentes(),
      this.prisma.horse.count({ where: { currentRating: { not: null } } }),
      this.prisma.horseRating.count({
        where: { isValidated: false, createdAt: { lt: ilYa7j } },
      }),
      lireEtatSauvegarde(process.env.SAUVEGARDE_ETAT_FICHIER, maintenant),
    ]);

    return {
      courses: {
        derniereCourse: jour(derniere?.raceDate),
        prochaineCourse: jour(prochaine?.raceDate),
        aVenir30Jours: aVenir,
        resultatsEnRetard: enRetard,
        arriveesIncoherentes: incoherentes,
      },
      ratings: {
        chevauxAvecRating: avecRating,
        enAttenteDeValidation: enAttente,
      },
      sauvegarde,
    };
  }

  private async arriveesIncoherentes(): Promise<number> {
    const lignes = await this.prisma.$queryRaw<{ n: bigint }[]>`
      SELECT count(DISTINCT race_id)::bigint AS n FROM (
        -- Place officielle = 1 + chevaux classés devant (ex æquo : 1, 1, 3).
        SELECT r.race_id
        FROM (
          SELECT race_id, position,
                 rank() OVER (PARTITION BY race_id ORDER BY position) AS rang
          FROM race_results WHERE NOT disqualified
        ) r
        WHERE r.position <> r.rang
        UNION
        SELECT r.race_id
        FROM race_results r
        GROUP BY r.race_id
        HAVING count(*) > (SELECT count(*) FROM race_entries e
                           WHERE e.race_id = r.race_id AND NOT e.scratched)
      ) t`;
    return Number(lignes[0]?.n ?? 0);
  }
}

/** Lit l'état écrit par scripts/sauvegarde.sh. Absent : sauvegarde non configurée. */
export async function lireEtatSauvegarde(
  chemin: string | undefined,
  maintenant = new Date(),
): Promise<EtatSauvegarde> {
  const vide: EtatSauvegarde = {
    configuree: false,
    derniere: null,
    ageHeures: null,
    reussie: null,
    tailleOctets: null,
  };
  if (!chemin) return vide;
  try {
    const etat = JSON.parse(await readFile(chemin, 'utf8')) as {
      fin?: string;
      reussie?: boolean;
      tailleOctets?: number;
    };
    const fin = etat.fin ? new Date(etat.fin) : null;
    const valide = fin && !Number.isNaN(fin.getTime());
    return {
      configuree: true,
      derniere: valide ? fin.toISOString() : null,
      ageHeures: valide
        ? Math.round(((maintenant.getTime() - fin.getTime()) / 3600000) * 10) /
          10
        : null,
      reussie: typeof etat.reussie === 'boolean' ? etat.reussie : null,
      tailleOctets:
        typeof etat.tailleOctets === 'number' ? etat.tailleOctets : null,
    };
  } catch {
    // Fichier configuré mais illisible : traité comme un échec.
    return { ...vide, configuree: true, reussie: false };
  }
}
