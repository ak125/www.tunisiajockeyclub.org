/**
 * Lecture des fiches publiques (cheval, jockey, entraîneur) depuis l'API.
 * 404 si la fiche n'existe pas ; 503 si l'API ne répond pas.
 */
export type TypeProfil = "chevaux" | "jockeys" | "entraineurs";

const DELAI_MS = 3000;

export async function lireProfil<T>(type: TypeProfil, id: string | undefined): Promise<T> {
  if (!id) throw new Response("Fiche introuvable", { status: 404 });
  const base = process.env.API_URL_INTERNE || "http://localhost:3000";
  let reponse: Response;
  try {
    reponse = await fetch(`${base}/api/profils/${type}/${encodeURIComponent(id)}`, {
      signal: AbortSignal.timeout(DELAI_MS),
    });
  } catch {
    throw new Response("Fiche momentanément indisponible", { status: 503 });
  }
  // L'API valide l'identifiant (400) et l'existence (404) : les deux valent « introuvable ».
  if (reponse.status === 404 || reponse.status === 400) {
    throw new Response("Fiche introuvable", { status: 404 });
  }
  if (!reponse.ok) throw new Response("Fiche momentanément indisponible", { status: 503 });
  return (await reponse.json()) as T;
}
