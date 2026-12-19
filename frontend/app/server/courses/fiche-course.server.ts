/**
 * Lecture de la fiche d'une course (étape 05 : Effect).
 *
 * Chaque échec a un nom, pour que la page dise la vérité au visiteur :
 * course introuvable, source en panne ou réponse incohérente. Plus aucun
 * résultat inventé quand quelque chose échoue.
 *
 * - Délai par tentative : la requête HTTP est annulée (AbortSignal) au-delà.
 * - Reprises : seulement pour une panne ou un délai dépassé, et seulement
 *   parce qu'il s'agit d'une lecture (GET sans effet de bord).
 * - Pilote Convex (étape 04B) : lu d'abord s'il est activé ; s'il ne connaît
 *   pas la course ou ne répond pas, on lit l'API Nest.
 */
import { Effect } from "effect";
import {
  convexActifPourCourses,
  lireFicheCourse as lireFicheConvex,
  versPageCourse,
  type FicheCourseConvex,
} from "~/server/courses-convex.server";
import {
  avecDelaiEtReprises,
  dependancesLectureParDefaut,
  type DependancesLecture,
  type ErreurLecture,
  Introuvable,
  issuePourPage,
  lireJsonApi,
  REF_VALIDE,
  SaisieInvalide,
  SourceIndisponible,
  type Source,
} from "~/server/lecture/lecture-api.server";

// ---------------------------------------------------------------- erreurs

// Erreurs et politique de lecture communes aux pages publiques.
export {
  AccesRefuse,
  DelaiDepasse,
  Introuvable,
  ReponseIncoherente,
  SaisieInvalide,
  SourceIndisponible,
  type ErreurLecture,
  type Source,
} from "~/server/lecture/lecture-api.server";

// ---------------------------------------------------------------- forme de la page

export interface LigneResultat {
  position: number;
  horseName: string;
  jockeyName: string;
  time: string | null;
  gap: string;
  /** Disqualifié : affiché après les classés, sans place officielle. */
  disqualifie: boolean;
}

export interface CoursePage {
  id: string;
  name: string;
  raceNumber: number | null;
  status: string;
  date: string | null;
  distance: number | null;
  distanceMeters: number | null;
  raceType: string | null;
  category: string | null;
  conditions: string | null;
  prizeMoney: number | null;
  maxRunners: number | null;
  participantCount: number;
  racecourse: { name: string; location: string | null } | null;
}

export interface FicheCourse {
  course: CoursePage;
  results: LigneResultat[];
  source: Source;
}

// ---------------------------------------------------------------- dépendances

export interface Dependances extends DependancesLecture {
  /** null = pilote Convex désactivé. */
  lireConvex: ((ref: string, signal: AbortSignal) => Promise<FicheCourseConvex | null>) | null;
}

export function dependancesParDefaut(env: NodeJS.ProcessEnv = process.env): Dependances {
  return {
    ...dependancesLectureParDefaut(env),
    // Le client HTTP Convex n'accepte pas de signal : le délai coupe l'attente,
    // la requête en vol se termine seule.
    lireConvex: convexActifPourCourses(env) ? (ref) => lireFicheConvex(ref, env.CONVEX_URL!) : null,
  };
}

// ---------------------------------------------------------------- lecture API Nest

const STATUTS_API: Record<string, string> = {
  completed: "finished",
  finished: "finished",
  official: "finished",
  scheduled: "scheduled",
  cancelled: "cancelled",
};

function estObjet(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}
const texte = (v: unknown): string | null => (typeof v === "string" && v.trim() !== "" ? v : null);
const nombre = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);

/** Convertit la réponse de `GET /api/courses/:id` ; null si sa forme est inattendue. */
export function depuisApi(json: unknown): FicheCourse | null {
  if (!estObjet(json)) return null;
  const id = json.id;
  const name = texte(json.name);
  const status = texte(json.status);
  const entries = json.raceEntries;
  const results = json.raceResults;
  if ((typeof id !== "string" && typeof id !== "number") || !name || !status) return null;
  if (!Array.isArray(entries) || !Array.isArray(results)) return null;

  const lignes: LigneResultat[] = [];
  for (const r of results) {
    if (!estObjet(r) || !estObjet(r.horse)) return null;
    const position = nombre(r.position);
    const cheval = texte(r.horse.name);
    if (position === null || !cheval) return null;
    const ecart = nombre(r.lengthsBehind);
    lignes.push({
      position,
      horseName: cheval,
      jockeyName: (estObjet(r.jockey) && texte(r.jockey.name)) || "Non spécifié",
      time: texte(r.time),
      gap: ecart !== null ? `${ecart}L` : "",
      disqualifie: r.disqualified === true,
    });
  }
  // Classés par place (ex æquo possibles), puis disqualifiés.
  lignes.sort((a, b) => Number(a.disqualifie) - Number(b.disqualifie) || a.position - b.position);
  for (const l of lignes) {
    const exAequo = lignes.filter((o) => !o.disqualifie && o.position === l.position).length > 1;
    if (l.disqualifie) l.gap = "Disqualifié";
    else if (l.position === 1) l.gap = exAequo ? "Gagnant ex æquo" : "Gagnant";
    else if (exAequo) l.gap = l.gap ? `${l.gap} (ex æquo)` : "Ex æquo";
  }

  const hippodrome = estObjet(json.racecourse) ? json.racecourse : null;
  return {
    course: {
      id: String(id),
      name,
      raceNumber: nombre(json.raceNumber),
      status: STATUTS_API[status] ?? status,
      date: texte(json.date),
      distance: nombre(json.distance),
      distanceMeters: nombre(json.distanceMeters),
      raceType: texte(json.raceType),
      category: texte(json.category),
      conditions: texte(json.conditions),
      prizeMoney: nombre(json.prizeMoney),
      maxRunners: nombre(json.maxRunners),
      participantCount: entries.length,
      racecourse:
        hippodrome && texte(hippodrome.name)
          ? { name: texte(hippodrome.name)!, location: texte(hippodrome.location) }
          : null,
    },
    results: lignes,
    source: "api",
  };
}

function lireApi(ref: string, d: Dependances): Effect.Effect<FicheCourse, ErreurLecture> {
  return lireJsonApi(`/api/courses/${encodeURIComponent(ref)}`, ref, depuisApi, d);
}

// ---------------------------------------------------------------- lecture Convex (pilote)

function lireConvex(
  ref: string,
  d: Dependances,
  lire: NonNullable<Dependances["lireConvex"]>,
): Effect.Effect<FicheCourse, ErreurLecture> {
  return Effect.tryPromise({
    try: (signal) => lire(ref, signal),
    catch: (e) => new SourceIndisponible({ source: "convex", detail: e instanceof Error ? e.message : String(e) }),
  }).pipe(
    Effect.flatMap((fiche) =>
      fiche ? Effect.succeed(versPageCourse(fiche) as FicheCourse) : Effect.fail(new Introuvable({ ref })),
    ),
    avecDelaiEtReprises("convex", d),
  );
}

// ---------------------------------------------------------------- point d'entrée

export function lireFiche(ref: string, d: Dependances): Effect.Effect<FicheCourse, ErreurLecture> {
  if (!REF_VALIDE.test(ref)) return Effect.fail(new SaisieInvalide({ ref }));
  const api = lireApi(ref, d);
  if (!d.lireConvex) return api;
  // Pilote : Convex d'abord ; s'il ne connaît pas la course ou est en panne, l'API.
  return lireConvex(ref, d, d.lireConvex).pipe(
    Effect.tapError((e) =>
      e._tag === "Introuvable" ? Effect.void : Effect.logWarning(`Pilote Convex : ${e._tag}, lecture de l'API`),
    ),
    Effect.catch(() => api),
  );
}

export type IssueLecture =
  | { etat: "ok"; fiche: FicheCourse }
  | { etat: "introuvable" }
  | { etat: "indisponible"; cause: ErreurLecture["_tag"] };

/** Exécute la lecture et la ramène à trois issues que la page sait afficher. */
export async function lireFichePourPage(
  ref: string,
  d: Dependances = dependancesParDefaut(),
  signal?: AbortSignal,
): Promise<IssueLecture> {
  const issue = await issuePourPage(lireFiche(ref, d), `Fiche course ${ref}`, signal);
  return issue.etat === "ok" ? { etat: "ok", fiche: issue.valeur } : issue;
}
