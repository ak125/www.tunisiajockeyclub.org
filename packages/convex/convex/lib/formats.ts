import { ConvexError } from "convex/values";

/** Nom en majuscules, sans accent ni espace superflu : sert à la recherche et aux doublons. */
export function normaliserNom(nom: string): string {
  return nom
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase()
    .replace(/[^A-Z0-9' -]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const DATE = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
const HEURE = /^([01]\d|2[0-3]):[0-5]\d$/;

/** Date locale de Tunis au format AAAA-MM-JJ, vérifiée jour par jour (pas de 31 février). */
export function verifierDate(date: string, champ = "date"): string {
  const ok = DATE.test(date) && new Date(`${date}T00:00:00Z`).toISOString().startsWith(date);
  if (!ok) throw new ConvexError({ code: "DATE_INVALIDE", champ, valeur: date });
  return date;
}

export function verifierHeure(heure: string): string {
  if (!HEURE.test(heure)) throw new ConvexError({ code: "HEURE_INVALIDE", valeur: heure });
  return heure;
}

/** Entier positif ou nul : poids en grammes, distance en mètres, montant en millimes, temps en ms. */
export function verifierEntier(valeur: number, champ: string, min = 0): number {
  if (!Number.isSafeInteger(valeur) || valeur < min) {
    throw new ConvexError({ code: "ENTIER_INVALIDE", champ, valeur });
  }
  return valeur;
}
