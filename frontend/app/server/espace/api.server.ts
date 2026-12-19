import { redirect } from "react-router";
import { enTetesVisiteur } from "~/utils/auth.server";

/**
 * Lecture d'une route privée de l'API, au nom du visiteur (son cookie).
 * - 401 : session expirée, renvoi vers la connexion ;
 * - 403 : accès refusé ;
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
  if (!reponse.ok) throw new Response("Service momentanément indisponible", { status: 503 });
  try {
    return (await reponse.json()) as T;
  } catch {
    throw new Response("Service momentanément indisponible", { status: 503 });
  }
}
