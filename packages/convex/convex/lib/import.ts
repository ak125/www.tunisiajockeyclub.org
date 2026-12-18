import { ConvexError } from "convex/values";
import { verifierClassement } from "../courses";

export { normaliserNom } from "./formats";

/**
 * Convertit un décimal de l'ancienne base (nombre ou texte, ex. "57.50") en
 * entier exact : decimalVersEntier("57.5", 3) = 57500. Le calcul se fait sur
 * le texte, sans virgule flottante. Vide → null. Une valeur plus précise que
 * l'unité cible est refusée plutôt qu'arrondie en silence.
 */
export function decimalVersEntier(valeur: unknown, decimales: number): number | null {
  if (valeur === null || valeur === undefined || valeur === "") return null;
  const texte = String(valeur).trim();
  const m = /^(-?)(\d+)(?:\.(\d+))?$/.exec(texte);
  if (!m) throw new ConvexError({ code: "DECIMAL_INVALIDE", valeur: texte });
  const [, signe, entiere, fraction = ""] = m;
  const fractionUtile = fraction.replace(/0+$/, "");
  if (fractionUtile.length > decimales) {
    throw new ConvexError({ code: "PRECISION_PERDUE", valeur: texte, decimales });
  }
  const n = Number(`${entiere}${fractionUtile.padEnd(decimales, "0")}`);
  if (!Number.isSafeInteger(n)) throw new ConvexError({ code: "DECIMAL_TROP_GRAND", valeur: texte });
  return signe === "-" ? -n : n;
}

/** "14:30:00" → "14:30". */
export function heureCourte(valeur: unknown): string | null {
  if (!valeur) return null;
  const m = /^([01]\d|2[0-3]):([0-5]\d)/.exec(String(valeur));
  return m ? `${m[1]}:${m[2]}` : null;
}

/** Même contrôle que la saisie, mais renvoie le problème au lieu d'échouer. */
export function verifierClassementSansErreur(
  lignes: Parameters<typeof verifierClassement>[0],
): string | null {
  try {
    verifierClassement(lignes);
    return null;
  } catch (e) {
    if (e instanceof ConvexError) return JSON.stringify(e.data);
    throw e;
  }
}
