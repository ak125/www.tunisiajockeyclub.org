/**
 * Liste publique des courses (/courses) et accueil, lus dans Convex
 * (étape M3).
 *
 * Trois issues seulement : la liste réelle (éventuellement vide), ou
 * « momentanément indisponible ». Jamais de programme inventé.
 */
import { api } from "@fafa/convex/convex/_generated/api";
import { type FunctionReturnType } from "convex/server";
import { Effect } from "effect";
import {
  aujourdhuiATunis,
  dependancesConvexParDefaut,
  type DependancesConvex,
  lireConvex,
} from "~/server/lecture/lecture-convex.server";
import { departIso, type FiltreStatut, type LigneCourse, STATUTS } from "~/shared/courses/statuts";

export type { LigneCourse };

const PAR_PAGE = 20;
/** Un curseur Convex est opaque ; on borne seulement sa taille et ses caractères. */
const CURSEUR = /^[A-Za-z0-9+/=_-]{1,2000}$/;

type LigneConvex = FunctionReturnType<typeof api.publiques.listeCourses>["page"][number];

export function versLigne(c: LigneConvex): LigneCourse {
  return {
    id: c.id,
    nom: c.nom,
    numero: c.numero,
    depart: departIso(c.date, c.heureDepart),
    sansHeure: c.heureDepart === null,
    statut: c.statut,
    distanceMetres: c.distanceM,
    hippodrome: c.hippodrome,
    partants: c.partants,
    gagnant: c.gagnant,
  };
}

export type ListeCourses =
  | { etat: "ok"; courses: LigneCourse[]; suite: string | null; debut: boolean; filtre: FiltreStatut | null }
  | { etat: "indisponible" };

export function lireParametres(url: URL): { curseur: string | null; filtre: FiltreStatut | null } {
  const s = url.searchParams.get("statut");
  const filtre = s && s in STATUTS ? (s as FiltreStatut) : null;
  const c = url.searchParams.get("suite");
  return { curseur: c && CURSEUR.test(c) ? c : null, filtre };
}

export async function lireListeCourses(
  url: URL,
  d: DependancesConvex = dependancesConvexParDefaut(),
  maintenant = new Date(),
): Promise<ListeCourses> {
  const { curseur, filtre } = lireParametres(url);
  const r = await Effect.runPromise(
    Effect.result(
      lireConvex(
        api.publiques.listeCourses,
        {
          filtre: filtre ?? "toutes",
          aujourdhui: aujourdhuiATunis(maintenant),
          paginationOpts: { numItems: PAR_PAGE, cursor: curseur },
        },
        "liste des courses",
        d,
      ),
    ),
  );
  if (r._tag === "Failure") {
    console.error(`Liste des courses : ${r.failure._tag}`);
    return { etat: "indisponible" };
  }
  const page = r.success;
  return {
    etat: "ok",
    courses: page.page.map(versLigne),
    suite: page.isDone ? null : page.continueCursor,
    debut: curseur === null,
    filtre,
  };
}

// ---------------------------------------------------------------- accueil

export interface ChiffresAccueil {
  jourTunis: string;
  coursesDuJour: number;
  coursesAVenir: number;
  jockeysActifs: number;
  chevauxActifs: number;
  annee: number;
  /** En dinars ; null si aucune allocation n'est connue cette année. */
  dotationsAnnee: number | null;
  plafond: number;
}

export type Accueil =
  | { etat: "ok"; aVenir: LigneCourse[]; resultats: LigneCourse[]; chiffres: ChiffresAccueil }
  | { etat: "indisponible" };

/** Accueil : courses à venir, derniers résultats et chiffres, en une lecture. */
export async function lireAccueil(
  d: DependancesConvex = dependancesConvexParDefaut(),
  maintenant = new Date(),
): Promise<Accueil> {
  const r = await Effect.runPromise(
    Effect.result(lireConvex(api.publiques.accueil, { aujourdhui: aujourdhuiATunis(maintenant) }, "accueil", d)),
  );
  if (r._tag === "Failure") {
    console.error(`Accueil : ${r.failure._tag}`);
    return { etat: "indisponible" };
  }
  const { aVenir, resultats, chiffres } = r.success;
  const { dotationsAnneeMillimes, ...reste } = chiffres;
  return {
    etat: "ok",
    aVenir: aVenir.map(versLigne),
    resultats: resultats.map(versLigne),
    chiffres: {
      ...reste,
      // 1 DT = 1 000 millimes.
      dotationsAnnee: dotationsAnneeMillimes === null ? null : dotationsAnneeMillimes / 1000,
    },
  };
}
