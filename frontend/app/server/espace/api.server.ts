import { redirect } from "react-router";
import { enTetesVisiteur } from "~/utils/auth.server";

/**
 * Lecture d'une route privée de l'API, au nom du visiteur (son cookie).
 * - 401 : session expirée, renvoi vers la connexion ;
 * - 403 : accès refusé ; 404 : introuvable ;
 * - panne, délai ou réponse illisible : 503, jamais de données de secours.
 */
export async function lireApiPrivee<T>(
  request: Request,
  chemin: string,
  dependances: { fetch?: typeof fetch; apiUrl?: string } = {},
): Promise<T> {
  const base = dependances.apiUrl ?? (process.env.API_URL_INTERNE || "http://localhost:3000");
  let reponse: Response;
  try {
    reponse = await (dependances.fetch ?? fetch)(new URL(chemin, base), {
      headers: { accept: "application/json", ...enTetesVisiteur(request) },
      signal: AbortSignal.timeout(3000),
    });
  } catch {
    throw new Response("Service momentanément indisponible", { status: 503 });
  }
  if (reponse.status === 401) {
    throw redirect(`/login?redirectTo=${encodeURIComponent(new URL(request.url).pathname)}`);
  }
  if (reponse.status === 403) throw new Response("Accès refusé", { status: 403 });
  if (reponse.status === 404) throw new Response("Introuvable", { status: 404 });
  if (!reponse.ok) throw new Response("Service momentanément indisponible", { status: 503 });
  try {
    return (await reponse.json()) as T;
  } catch {
    throw new Response("Service momentanément indisponible", { status: 503 });
  }
}

/** Résultat d'une écriture : refus métier lisible (400, 404, 409) ou succès. */
export type ResultatEcriture<T> =
  | { ok: true; donnees: T }
  | { ok: false; statut: number; erreurs: string[] };

/**
 * Écriture dans une route privée de l'API, au nom du visiteur. Les refus
 * métier (400, 404, 409) reviennent avec leurs messages pour être affichés
 * dans le formulaire ; 401 renvoie vers la connexion, 403 refuse ; le reste
 * est une panne (503). Une écriture n'est jamais rejouée automatiquement.
 */
export async function ecrireApiPrivee<T>(
  request: Request,
  methode: "POST" | "PUT" | "PATCH",
  chemin: string,
  corps: unknown,
  dependances: { fetch?: typeof fetch; apiUrl?: string } = {},
): Promise<ResultatEcriture<T>> {
  const base = dependances.apiUrl ?? (process.env.API_URL_INTERNE || "http://localhost:3000");
  let reponse: Response;
  try {
    reponse = await (dependances.fetch ?? fetch)(new URL(chemin, base), {
      method: methode,
      headers: {
        accept: "application/json",
        "content-type": "application/json",
        ...enTetesVisiteur(request),
      },
      body: JSON.stringify(corps),
      signal: AbortSignal.timeout(10000),
    });
  } catch {
    throw new Response("Service momentanément indisponible", { status: 503 });
  }
  if (reponse.status === 401) {
    throw redirect(`/login?redirectTo=${encodeURIComponent(new URL(request.url).pathname)}`);
  }
  if (reponse.status === 403) throw new Response("Accès refusé", { status: 403 });
  let json: unknown = null;
  try {
    json = await reponse.json();
  } catch {
    json = null;
  }
  if (reponse.ok) return { ok: true, donnees: json as T };
  if ([400, 404, 409].includes(reponse.status)) {
    return { ok: false, statut: reponse.status, erreurs: lireErreurs(json) };
  }
  throw new Response("Service momentanément indisponible", { status: 503 });
}

/** Messages d'erreur de l'API : `erreurs` (règles métier) ou `errors` (validation des champs). */
function lireErreurs(json: unknown): string[] {
  if (typeof json !== "object" || json === null) return ["Saisie refusée."];
  const j = json as { erreurs?: unknown; errors?: unknown; message?: unknown };
  if (Array.isArray(j.erreurs)) return j.erreurs.filter((e): e is string => typeof e === "string");
  if (Array.isArray(j.errors)) {
    return j.errors.map((e) => {
      const { field, message } = (e ?? {}) as { field?: unknown; message?: unknown };
      // Les messages nomment déjà le champ ; pour une liste, on précise la ligne.
      const ligne = typeof field === "string" ? /^[a-z]+\.(\d+)\./i.exec(field) : null;
      const texte = typeof message === "string" ? message : "Valeur invalide.";
      return ligne?.[1] ? `Ligne ${Number(ligne[1]) + 1} : ${texte}` : texte;
    });
  }
  return [typeof j.message === "string" ? j.message : "Saisie refusée."];
}
