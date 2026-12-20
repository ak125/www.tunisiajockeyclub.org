/**
 * Lecture d'une ressource publique de l'API (Effect).
 *
 * Politique commune à toutes les pages publiques (étape 05, étendue) :
 * - chaque échec a un nom : saisie invalide, introuvable, accès refusé,
 *   délai dépassé, source indisponible, réponse incohérente ;
 * - délai par tentative, la requête HTTP est annulée au-delà ;
 * - reprises seulement après une panne ou un délai dépassé, parce qu'il
 *   s'agit de lectures sans effet de bord ;
 * - jamais de donnée de secours : la page dit « introuvable » ou
 *   « momentanément indisponible ».
 */
import { Data, Effect, Schedule } from "effect";

export type Source = "api" | "convex";

export class SaisieInvalide extends Data.TaggedError("SaisieInvalide")<{ readonly ref: string }> {}
export class Introuvable extends Data.TaggedError("Introuvable")<{ readonly ref: string }> {}
export class AccesRefuse extends Data.TaggedError("AccesRefuse")<{ readonly statut: number }> {}
export class DelaiDepasse extends Data.TaggedError("DelaiDepasse")<{ readonly source: Source; readonly ms: number }> {}
export class SourceIndisponible extends Data.TaggedError("SourceIndisponible")<{
  readonly source: Source;
  readonly detail: string;
}> {}
export class ReponseIncoherente extends Data.TaggedError("ReponseIncoherente")<{
  readonly source: Source;
  readonly detail: string;
}> {}

export type ErreurLecture =
  | SaisieInvalide
  | Introuvable
  | AccesRefuse
  | DelaiDepasse
  | SourceIndisponible
  | ReponseIncoherente;

/** Ce dont une lecture a besoin ; les tests remplacent fetch et les délais. */
export interface DependancesLecture {
  fetch: typeof fetch;
  apiUrl: string;
  delaiMs: number;
  reprises: number;
  premiereAttenteMs: number;
}

export function dependancesLectureParDefaut(env: NodeJS.ProcessEnv = process.env): DependancesLecture {
  return {
    fetch: globalThis.fetch,
    apiUrl: env.API_URL_INTERNE || "http://localhost:3000",
    delaiMs: 2500,
    reprises: 2,
    premiereAttenteMs: 200,
  };
}

/** Identifiant acceptable dans une adresse : vérifié avant tout appel réseau. */
export const REF_VALIDE = /^[A-Za-z0-9_-]{1,64}$/;

const reessayable = (e: ErreurLecture) => e._tag === "SourceIndisponible" || e._tag === "DelaiDepasse";

export function avecDelaiEtReprises(source: Source, d: Pick<DependancesLecture, "delaiMs" | "reprises" | "premiereAttenteMs">) {
  return <A>(eff: Effect.Effect<A, ErreurLecture>): Effect.Effect<A, ErreurLecture> =>
    eff.pipe(
      Effect.timeout(d.delaiMs),
      Effect.catchTag("TimeoutError", () => Effect.fail(new DelaiDepasse({ source, ms: d.delaiMs }))),
      Effect.retry({
        schedule: Schedule.exponential(d.premiereAttenteMs),
        times: d.reprises,
        while: reessayable,
      }),
    );
}

/**
 * GET `chemin` sur l'API, puis `convertir` sur le JSON (null = forme
 * inattendue). `ref` sert aux erreurs « introuvable » et « saisie invalide ».
 */
export function lireJsonApi<A>(
  chemin: string,
  ref: string,
  convertir: (json: unknown) => A | null,
  d: DependancesLecture,
): Effect.Effect<A, ErreurLecture> {
  const url = `${d.apiUrl}${chemin}`;
  return Effect.tryPromise({
    try: (signal) => d.fetch(url, { signal, headers: { accept: "application/json" } }),
    catch: (e) => new SourceIndisponible({ source: "api", detail: e instanceof Error ? e.message : String(e) }),
  }).pipe(
    Effect.flatMap((rep): Effect.Effect<unknown, ErreurLecture> => {
      if (rep.status === 404) return Effect.fail(new Introuvable({ ref }));
      if (rep.status === 400) return Effect.fail(new SaisieInvalide({ ref }));
      if (rep.status === 401 || rep.status === 403) return Effect.fail(new AccesRefuse({ statut: rep.status }));
      if (!rep.ok) return Effect.fail(new SourceIndisponible({ source: "api", detail: `HTTP ${rep.status}` }));
      return Effect.tryPromise({
        try: () => rep.json() as Promise<unknown>,
        catch: () => new ReponseIncoherente({ source: "api", detail: "JSON illisible" }),
      });
    }),
    Effect.flatMap((json) => {
      const valeur = convertir(json);
      return valeur !== null
        ? Effect.succeed(valeur)
        : Effect.fail(new ReponseIncoherente({ source: "api", detail: "forme inattendue" }));
    }),
    avecDelaiEtReprises("api", d),
  );
}

export type IssueLecture<A> =
  | { etat: "ok"; valeur: A }
  | { etat: "introuvable" }
  | { etat: "indisponible"; cause: ErreurLecture["_tag"] };

/** Exécute une lecture et la ramène aux trois issues qu'une page sait afficher. */
export async function issuePourPage<A>(
  lecture: Effect.Effect<A, ErreurLecture>,
  libelle: string,
  signal?: AbortSignal,
): Promise<IssueLecture<A>> {
  const r = await Effect.runPromise(Effect.result(lecture), signal ? { signal } : undefined);
  if (r._tag === "Success") return { etat: "ok", valeur: r.success };
  const e = r.failure;
  if (e._tag === "Introuvable" || e._tag === "SaisieInvalide") return { etat: "introuvable" };
  console.error(`${libelle} : ${e._tag}`, "detail" in e ? e.detail : "");
  return { etat: "indisponible", cause: e._tag };
}
