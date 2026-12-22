/**
 * Lecture publique dans Convex (étape M3), avec la politique commune aux
 * pages publiques : erreurs nommées, délai par tentative, reprises sur panne
 * seulement, jamais de donnée de secours.
 */
import { ConvexHttpClient } from "convex/browser";
import { type FunctionArgs, type FunctionReference, type FunctionReturnType } from "convex/server";
import { ConvexError } from "convex/values";
import { Effect } from "effect";
import {
  avecDelaiEtReprises,
  type ErreurLecture,
  Introuvable,
  issuePourPage,
  type IssueLecture,
  ReponseIncoherente,
  SaisieInvalide,
  SourceIndisponible,
} from "~/server/lecture/lecture-api.server";

/** Ce que la lecture utilise du client Convex : les tests le remplacent. */
export interface ClientLecture {
  query<Q extends FunctionReference<"query">>(fonction: Q, args: FunctionArgs<Q>): Promise<FunctionReturnType<Q>>;
}

export interface DependancesConvex {
  client: ClientLecture;
  delaiMs: number;
  reprises: number;
  premiereAttenteMs: number;
}

let clientPartage: { url: string; client: ConvexHttpClient } | null = null;

/** Client anonyme : les lectures publiques ne portent aucune session. */
export function dependancesConvexParDefaut(env: NodeJS.ProcessEnv = process.env): DependancesConvex {
  const url = env.CONVEX_URL;
  let client: ClientLecture;
  if (!url) {
    client = { query: () => Promise.reject(new Error("CONVEX_URL manquant")) };
  } else {
    if (clientPartage?.url !== url) clientPartage = { url, client: new ConvexHttpClient(url) };
    client = clientPartage.client;
  }
  return { client, delaiMs: 2500, reprises: 2, premiereAttenteMs: 200 };
}

/** Code d'une erreur métier Convex (`ConvexError({ code })`), s'il y en a un. */
function codeErreur(e: unknown): string | null {
  if (!(e instanceof ConvexError)) return null;
  const d: unknown = e.data;
  return typeof d === "object" && d !== null && typeof (d as { code?: unknown }).code === "string"
    ? (d as { code: string }).code
    : "INCONNU";
}

/**
 * Appelle une requête Convex publique. `null` devient « introuvable »
 * (sauf `nullEstValide`), une erreur métier « saisie invalide » ou « réponse
 * incohérente », une panne « source indisponible ».
 */
export function lireConvex<Q extends FunctionReference<"query">>(
  fonction: Q,
  args: FunctionArgs<Q>,
  ref: string,
  d: DependancesConvex,
): Effect.Effect<NonNullable<FunctionReturnType<Q>>, ErreurLecture> {
  return Effect.tryPromise({
    // Le client HTTP Convex n'accepte pas de signal : le délai coupe l'attente.
    try: () => d.client.query(fonction, args),
    catch: (e): ErreurLecture => {
      const code = codeErreur(e);
      if (code === "DATE_INVALIDE") return new SaisieInvalide({ ref });
      if (code !== null) return new ReponseIncoherente({ source: "convex", detail: code });
      return new SourceIndisponible({ source: "convex", detail: e instanceof Error ? e.message : String(e) });
    },
  }).pipe(
    Effect.flatMap((valeur) =>
      valeur === null || valeur === undefined
        ? Effect.fail(new Introuvable({ ref }))
        : Effect.succeed(valeur as NonNullable<FunctionReturnType<Q>>),
    ),
    avecDelaiEtReprises("convex", d),
  );
}

/** Lecture ramenée aux trois issues qu'une page sait afficher. */
export function lireConvexPourPage<Q extends FunctionReference<"query">>(
  fonction: Q,
  args: FunctionArgs<Q>,
  libelle: string,
  d: DependancesConvex = dependancesConvexParDefaut(),
  signal?: AbortSignal,
): Promise<IssueLecture<NonNullable<FunctionReturnType<Q>>>> {
  return issuePourPage(lireConvex(fonction, args, libelle, d), libelle, signal);
}

/** Date du jour à Tunis (AAAA-MM-JJ), quel que soit le fuseau du serveur. */
export function aujourdhuiATunis(maintenant = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Tunis" }).format(maintenant);
}
