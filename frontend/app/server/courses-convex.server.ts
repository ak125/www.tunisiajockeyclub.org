/**
 * Pilote Convex (étape 04B) : lecture de la fiche d'une course dans Convex.
 *
 * Activé seulement si SOURCE_COURSES=convex et CONVEX_URL sont définis.
 * Sinon, ou si Convex ne répond pas, la page garde sa source actuelle
 * (API Nest / PostgreSQL). Aucune écriture ne passe par ici.
 */
import { ConvexHttpClient } from "convex/browser";
import { makeFunctionReference } from "convex/server";

/** Forme renvoyée par la requête Convex `courses:fichePublique`. */
export interface FicheCourseConvex {
  id: string;
  numero: number;
  nom: string;
  statut: "programmee" | "declaree" | "officielle" | "annulee";
  date: string | null;
  heureDepart: string | null;
  distanceM: number;
  type: string | null;
  categorie: string | null;
  conditions: string | null;
  allocationMillimes: number | null;
  partantsMax: number | null;
  hippodrome: { nom: string; ville: string | null } | null;
  partants: {
    dossard: number | null;
    statut: "declare" | "non_partant" | "couru" | "non_classe" | "disqualifie";
    placeOfficielle: number | null;
    exAequo: boolean;
    tempsMs: number | null;
    ecartTexte: string | null;
    ecartCentiemesLongueur: number | null;
    chevalNom: string | null;
    jockeyNom: string | null;
  }[];
}

const fichePublique = makeFunctionReference<"query", { ref: string }, FicheCourseConvex | null>(
  "courses:fichePublique",
);

export function convexActifPourCourses(env: NodeJS.ProcessEnv = process.env): boolean {
  return env.SOURCE_COURSES === "convex" && Boolean(env.CONVEX_URL);
}

export async function lireFicheCourse(ref: string, url = process.env.CONVEX_URL!): Promise<FicheCourseConvex | null> {
  return await new ConvexHttpClient(url).query(fichePublique, { ref });
}

const STATUTS = { programmee: "scheduled", declaree: "finished", officielle: "finished", annulee: "cancelled" } as const;

/** Temps en ms → 1'38''42 (format des programmes hippiques). */
export function formaterTemps(ms: number): string {
  const minutes = Math.floor(ms / 60_000);
  const secondes = Math.floor((ms % 60_000) / 1000);
  const centiemes = Math.floor((ms % 1000) / 10);
  return `${minutes}'${String(secondes).padStart(2, "0")}''${String(centiemes).padStart(2, "0")}`;
}

/**
 * Convertit la fiche Convex vers la forme attendue par la page existante,
 * pour que le pilote ne touche pas à l'affichage.
 */
export function versPageCourse(f: FicheCourseConvex) {
  // La Tunisie est à UTC+1 toute l'année (pas d'heure d'été).
  const date = f.date ? `${f.date}T${f.heureDepart ?? "00:00"}:00+01:00` : null;
  const classes = f.partants
    .filter((p) => p.placeOfficielle !== null)
    .sort((a, b) => a.placeOfficielle! - b.placeOfficielle! || (a.dossard ?? 0) - (b.dossard ?? 0));
  return {
    course: {
      id: f.id,
      name: f.nom,
      raceNumber: f.numero,
      status: STATUTS[f.statut],
      date,
      distance: f.distanceM,
      distanceMeters: f.distanceM,
      raceType: f.type,
      category: f.categorie,
      conditions: f.conditions,
      // Affichage en dinars : 1 DT = 1 000 millimes.
      prizeMoney: f.allocationMillimes === null ? null : f.allocationMillimes / 1000,
      maxRunners: f.partantsMax,
      participantCount: f.partants.filter((p) => p.statut !== "non_partant").length,
      racecourse: f.hippodrome ? { name: f.hippodrome.nom, location: f.hippodrome.ville } : null,
    },
    results: f.statut === "officielle" || f.statut === "declaree"
      ? classes.map((p) => ({
          position: p.placeOfficielle!,
          horseName: p.chevalNom ?? "Inconnu",
          jockeyName: p.jockeyNom ?? "Non spécifié",
          time: p.tempsMs === null ? null : formaterTemps(p.tempsMs),
          gap: p.placeOfficielle === 1 && !p.exAequo ? "Gagnant" : (p.ecartTexte ?? (p.ecartCentiemesLongueur !== null ? `${p.ecartCentiemesLongueur / 100}L` : "")),
          // Le pilote Convex ne renvoie que les chevaux classés.
          disqualifie: false,
        }))
      : [],
    source: "convex" as const,
  };
}
