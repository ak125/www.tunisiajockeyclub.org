/** Saisie des courses : types renvoyés par Convex et libellés, partagés entre serveur et pages. */
import  { type api } from "@fafa/convex/convex/_generated/api";
import  { type FunctionReturnType } from "convex/server";

export type Choix = FunctionReturnType<typeof api.saisie.choix>;
export type LigneListe = FunctionReturnType<typeof api.saisie.listeCourses>[number];
export type CourseDetail = NonNullable<FunctionReturnType<typeof api.saisie.course>>;
export type Partant = CourseDetail["partants"][number];
export type StatutCourse = CourseDetail["statut"];
export type StatutPartant = Partant["statut"];

export const LIBELLES_STATUT: Record<StatutCourse, string> = {
  programmee: "Programmée",
  declaree: "Arrivée saisie",
  officielle: "Officielle",
  annulee: "Annulée",
};

/** Issue d'un partant à l'arrivée (les non-partants sont réglés avec les partants). */
export const ISSUES_ARRIVEE = {
  couru: "Classé",
  non_classe: "Non classé (tombé, arrêté…)",
  disqualifie: "Disqualifié",
} as const satisfies Partial<Record<StatutPartant, string>>;

export const LIBELLES_DECISION: Record<CourseDetail["historique"][number]["type"], string> = {
  arrivee: "Arrivée saisie",
  officialisation: "Résultat officialisé",
  reclamation: "Réclamation",
  correction: "Correction",
};

/** Entier en millièmes (millimes, grammes, millisecondes) affiché en unités, virgule décimale. */
export const enUnites = (milliemes: number | null) =>
  milliemes === null ? "" : String(milliemes / 1000).replace(".", ",");
