/**
 * Fiche publique d'une course (/races/:id), lue dans Convex (étape M3).
 *
 * Chaque échec a un nom, pour que la page dise la vérité au visiteur :
 * course introuvable, source en panne ou réponse incohérente. Les résultats
 * ne s'affichent qu'une fois la course officialisée : la page les présente
 * comme « résultats officiels ».
 */
import { api } from "@fafa/convex/convex/_generated/api";
import { type FunctionReturnType } from "convex/server";
import { Effect } from "effect";
import { type ErreurLecture, issuePourPage, REF_VALIDE, SaisieInvalide } from "~/server/lecture/lecture-api.server";
import {
  dependancesConvexParDefaut,
  type DependancesConvex,
  lireConvex,
} from "~/server/lecture/lecture-convex.server";
import { departIso } from "~/shared/courses/statuts";

export type FicheCourseConvex = NonNullable<FunctionReturnType<typeof api.courses.fichePublique>>;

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
  status: "scheduled" | "finished" | "cancelled";
  date: string | null;
  distance: number | null;
  distanceMeters: number | null;
  raceType: string | null;
  category: string | null;
  conditions: string | null;
  /** En dinars. */
  prizeMoney: number | null;
  maxRunners: number | null;
  participantCount: number;
  racecourse: { name: string; location: string | null } | null;
}

export interface FicheCourse {
  course: CoursePage;
  results: LigneResultat[];
}

// Une arrivée déclarée mais pas officialisée est « terminée, résultats pas encore publiés ».
const STATUTS = { programmee: "scheduled", declaree: "finished", officielle: "finished", annulee: "cancelled" } as const;

/** Temps en ms → 1'38''42 (format des programmes hippiques). */
export function formaterTemps(ms: number): string {
  const minutes = Math.floor(ms / 60_000);
  const secondes = Math.floor((ms % 60_000) / 1000);
  const centiemes = Math.floor((ms % 1000) / 10);
  return `${minutes}'${String(secondes).padStart(2, "0")}''${String(centiemes).padStart(2, "0")}`;
}

/** Convertit la fiche Convex vers la forme de la page. */
export function versPageCourse(f: FicheCourseConvex): FicheCourse {
  const officielle = f.statut === "officielle";
  const classes = f.partants
    .filter((p) => p.placeOfficielle !== null && p.statut === "couru")
    .sort((a, b) => a.placeOfficielle! - b.placeOfficielle! || (a.dossard ?? 0) - (b.dossard ?? 0));
  const disqualifies = f.partants.filter((p) => p.statut === "disqualifie");
  return {
    course: {
      id: f.id,
      name: f.nom,
      raceNumber: f.numero,
      status: STATUTS[f.statut],
      date: departIso(f.date, f.heureDepart),
      distance: f.distanceM,
      distanceMeters: f.distanceM,
      raceType: f.type,
      category: f.categorie,
      conditions: f.conditions,
      // 1 DT = 1 000 millimes.
      prizeMoney: f.allocationMillimes === null ? null : f.allocationMillimes / 1000,
      maxRunners: f.partantsMax,
      participantCount: f.partants.filter((p) => p.statut !== "non_partant").length,
      racecourse: f.hippodrome ? { name: f.hippodrome.nom, location: f.hippodrome.ville } : null,
    },
    results: officielle
      ? [
          ...classes.map((p) => {
            const exAequo = classes.filter((o) => o.placeOfficielle === p.placeOfficielle).length > 1;
            const ecart =
              p.ecartTexte ?? (p.ecartCentiemesLongueur !== null ? `${p.ecartCentiemesLongueur / 100}L` : "");
            return {
              position: p.placeOfficielle!,
              horseName: p.chevalNom ?? "Inconnu",
              jockeyName: p.jockeyNom ?? "Non spécifié",
              time: p.tempsMs === null ? null : formaterTemps(p.tempsMs),
              gap:
                p.placeOfficielle === 1
                  ? exAequo
                    ? "Gagnant ex æquo"
                    : "Gagnant"
                  : exAequo && !/æquo/.test(ecart)
                    ? ecart
                      ? `${ecart} (ex æquo)`
                      : "Ex æquo"
                    : ecart,
              disqualifie: false,
            };
          }),
          ...disqualifies.map((p) => ({
            position: 0,
            horseName: p.chevalNom ?? "Inconnu",
            jockeyName: p.jockeyNom ?? "Non spécifié",
            time: null,
            gap: "Disqualifié",
            disqualifie: true,
          })),
        ]
      : [],
  };
}

export function lireFiche(ref: string, d: DependancesConvex): Effect.Effect<FicheCourse, ErreurLecture> {
  if (!REF_VALIDE.test(ref)) return Effect.fail(new SaisieInvalide({ ref }));
  return lireConvex(api.courses.fichePublique, { ref }, ref, d).pipe(Effect.map(versPageCourse));
}

export type IssueLecture =
  | { etat: "ok"; fiche: FicheCourse }
  | { etat: "introuvable" }
  | { etat: "indisponible"; cause: ErreurLecture["_tag"] };

/** Exécute la lecture et la ramène à trois issues que la page sait afficher. */
export async function lireFichePourPage(
  ref: string,
  d: DependancesConvex = dependancesConvexParDefaut(),
  signal?: AbortSignal,
): Promise<IssueLecture> {
  const issue = await issuePourPage(lireFiche(ref, d), `Fiche course ${ref}`, signal);
  return issue.etat === "ok" ? { etat: "ok", fiche: issue.valeur } : issue;
}
