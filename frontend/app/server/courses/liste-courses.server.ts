/**
 * Liste publique des courses (/courses), lue dans l'API Nest.
 *
 * Trois issues seulement, comme la fiche d'une course : la liste réelle
 * (éventuellement vide), ou « momentanément indisponible ». Jamais de
 * programme inventé quand l'API ne répond pas.
 */

import { type FiltreStatut, type LigneCourse, STATUTS } from "~/shared/courses/statuts";

export type { LigneCourse };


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

// ---------------------------------------------------------------- accueil

export interface ChiffresAccueil {
  jourTunis: string;
  coursesDuJour: number;
  coursesAVenir: number;
  jockeysActifs: number;
  chevauxActifs: number;
  annee: number;
  dotationsAnnee: number | null;
}

export type Accueil =
  | { etat: "ok"; aVenir: LigneCourse[]; resultats: LigneCourse[]; chiffres: ChiffresAccueil | null }
  | { etat: "indisponible" };

async function lireJson(f: typeof fetch, url: URL): Promise<unknown> {
  const r = await f(url, { headers: { accept: "application/json" }, signal: AbortSignal.timeout(DELAI_MS) });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.json();
}

function versLignes(brut: unknown): LigneCourse[] {
  if (!Array.isArray(brut)) throw new Error("liste attendue");
  const lignes = brut.map(versLigne);
  if (lignes.some((l) => l === null)) throw new Error("ligne illisible");
  return lignes as LigneCourse[];
}

export function versChiffres(brut: unknown): ChiffresAccueil | null {
  if (typeof brut !== "object" || brut === null) return null;
  const c = brut as Record<string, unknown>;
  const entier = (v: unknown) => typeof v === "number" && Number.isInteger(v) && v >= 0;
  if (![c.coursesDuJour, c.coursesAVenir, c.jockeysActifs, c.chevauxActifs, c.annee].every(entier)) return null;
  if (typeof c.jourTunis !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(c.jourTunis)) return null;
  const d = c.dotationsAnnee;
  if (d !== null && !(typeof d === "number" && Number.isFinite(d) && d >= 0)) return null;
  return c as unknown as ChiffresAccueil;
}

/**
 * Accueil : courses à venir, derniers résultats et chiffres.
 * Si les courses ne se lisent pas, toute la section est « indisponible » ;
 * si seuls les chiffres manquent, ils ne sont simplement pas affichés.
 */
export async function lireAccueil(dependances: { fetch?: typeof fetch; apiUrl?: string } = {}): Promise<Accueil> {
  const f = dependances.fetch ?? fetch;
  const base = dependances.apiUrl ?? (process.env.API_URL_INTERNE || "http://localhost:3000");
  const [aVenir, resultats, chiffres] = await Promise.allSettled([
    lireJson(f, new URL("/api/courses/upcoming?limit=5", base)).then(versLignes),
    lireJson(f, new URL("/api/courses/recent-results?limit=5", base)).then(versLignes),
    lireJson(f, new URL("/api/courses/chiffres", base)).then(versChiffres),
  ]);
  if (aVenir.status === "rejected" || resultats.status === "rejected") return { etat: "indisponible" };
  return {
    etat: "ok",
    aVenir: aVenir.value,
    resultats: resultats.value,
    chiffres: chiffres.status === "fulfilled" ? chiffres.value : null,
  };
}
