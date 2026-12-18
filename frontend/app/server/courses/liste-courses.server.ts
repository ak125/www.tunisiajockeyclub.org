/**
 * Liste publique des courses (/courses), lue dans l'API Nest.
 *
 * Trois issues seulement, comme la fiche d'une course : la liste réelle
 * (éventuellement vide), ou « momentanément indisponible ». Jamais de
 * programme inventé quand l'API ne répond pas.
 */

import { type FiltreStatut, STATUTS } from "~/shared/courses/statuts";

export interface LigneCourse {
  id: string;
  nom: string;
  numero: number | null;
  /** ISO 8601, ou null si la base n'a pas de date exploitable. */
  depart: string | null;
  statut: string;
  distanceMetres: number | null;
  hippodrome: string | null;
  partants: number;
  gagnant: string | null;
}

export type ListeCourses =
  | {
      etat: "ok";
      courses: LigneCourse[];
      page: number;
      pages: number;
      total: number;
      filtre: FiltreStatut | null;
    }
  | { etat: "indisponible" };

const DELAI_MS = 3000;
const PAR_PAGE = 20;

export function lireParametres(url: URL): { page: number; filtre: FiltreStatut | null } {
  const brut = Number.parseInt(url.searchParams.get("page") ?? "1", 10);
  const page = Number.isFinite(brut) && brut >= 1 && brut <= 10_000 ? brut : 1;
  const s = url.searchParams.get("statut");
  const filtre = s && s in STATUTS ? (s as FiltreStatut) : null;
  return { page, filtre };
}

function texte(v: unknown): string | null {
  return typeof v === "string" && v.trim() !== "" ? v : null;
}

function nombre(v: unknown): number | null {
  return typeof v === "number" && Number.isFinite(v) ? v : null;
}

/** Valide une ligne de l'API ; null si elle est inexploitable. */
export function versLigne(brut: unknown): LigneCourse | null {
  if (typeof brut !== "object" || brut === null) return null;
  const c = brut as Record<string, unknown>;
  const id = texte(c.id);
  const nom = texte(c.name);
  if (!id || !nom) return null;
  const date = texte(c.date);
  const depart = date && !Number.isNaN(Date.parse(date)) ? date : null;
  const hippo = typeof c.racecourse === "object" && c.racecourse !== null
    ? texte((c.racecourse as Record<string, unknown>).name)
    : null;
  const g = typeof c.winner === "object" && c.winner !== null
    ? texte((c.winner as Record<string, unknown>).name)
    : null;
  return {
    id,
    nom,
    numero: nombre(c.raceNumber),
    depart,
    statut: texte(c.status) ?? "inconnu",
    distanceMetres: nombre(c.distanceMeters),
    hippodrome: hippo,
    partants: nombre(c.participantCount) ?? 0,
    gagnant: g,
  };
}

export async function lireListeCourses(
  url: URL,
  dependances: { fetch?: typeof fetch; apiUrl?: string } = {},
): Promise<ListeCourses> {
  const { page, filtre } = lireParametres(url);
  const base = dependances.apiUrl ?? (process.env.API_URL_INTERNE || "http://localhost:3000");
  const requete = new URL("/api/courses", base);
  requete.searchParams.set("page", String(page));
  requete.searchParams.set("limit", String(PAR_PAGE));
  if (filtre) requete.searchParams.set("status", STATUTS[filtre].api);

  let reponse: Response;
  try {
    reponse = await (dependances.fetch ?? fetch)(requete, {
      headers: { accept: "application/json" },
      signal: AbortSignal.timeout(DELAI_MS),
    });
  } catch {
    return { etat: "indisponible" };
  }
  if (!reponse.ok) return { etat: "indisponible" };

  let corps: unknown;
  try {
    corps = await reponse.json();
  } catch {
    return { etat: "indisponible" };
  }
  const c = (typeof corps === "object" && corps !== null ? corps : {}) as Record<string, unknown>;
  if (!Array.isArray(c.courses)) return { etat: "indisponible" };
  const courses = c.courses.map(versLigne);
  // Une ligne illisible rend toute la liste douteuse : on ne l'affiche pas à moitié.
  if (courses.some((l) => l === null)) return { etat: "indisponible" };
  return {
    etat: "ok",
    courses: courses as LigneCourse[],
    page,
    pages: Math.max(1, nombre(c.totalPages) ?? 1),
    total: nombre(c.totalItems) ?? courses.length,
    filtre,
  };
}
