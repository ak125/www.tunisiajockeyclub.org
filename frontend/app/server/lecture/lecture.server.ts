/**
 * Politique de lecture des pages publiques (Effect), commune à toutes les
 * sources (aujourd'hui Convex seul, depuis M5).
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

export type Source = "convex";

export class SaisieInvalide extends Data.TaggedError("SaisieInvalide")<{ readonly ref: string }> {}
export class Introuvable extends Data.TaggedError("Introuvable")<{ readonly ref: string }> {}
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
  | DelaiDepasse
  | SourceIndisponible
  | ReponseIncoherente;

/** Délais et reprises d'une lecture ; les tests les raccourcissent. */
export interface PolitiqueLecture {
  delaiMs: number;
  reprises: number;
  premiereAttenteMs: number;
}

/** Identifiant acceptable dans une adresse : vérifié avant tout appel réseau. */
export const REF_VALIDE = /^[A-Za-z0-9_-]{1,64}$/;

const reessayable = (e: ErreurLecture) => e._tag === "SourceIndisponible" || e._tag === "DelaiDepasse";

export function avecDelaiEtReprises(source: Source, d: PolitiqueLecture) {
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
