/**
 * Écart d'arrivée écrit en toutes lettres (« 1 L ½ », « courte tête »),
 * converti en centièmes de longueur. Convention française : l'écart d'un
 * cheval se mesure au cheval classé juste avant lui.
 *
 * Valeurs des petits écarts : celles en usage en Grande-Bretagne et en
 * France (nez 0,05 L ; courte tête 0,1 ; tête 0,2 ; courte encolure 0,25 ;
 * encolure 0,3). Aucun texte officiel tunisien n'a été fourni : à confirmer
 * par le club.
 */

const MOTS: [RegExp, number][] = [
  [/^(ex[- ]?(ae|æ)quo|dead[- ]?heat)$/, 0],
  [/^nez$/, 5],
  [/^courte[- ]t[eê]te$/, 10],
  [/^t[eê]te$/, 20],
  [/^courte[- ]encolure$/, 25],
  [/^encolure$/, 30],
];

const FRACTIONS: Record<string, number> = { "": 0, "¼": 25, "1/4": 25, "½": 50, "1/2": 50, "¾": 75, "3/4": 75 };

/**
 * Centièmes de longueur, ou null si le texte n'est pas reconnu. Accepte
 * « 2 L », « 2 L ½ », « 2 L 1/2 », « 2,5 L », « ½ L », « 3/4 L », « 2 longueurs ».
 */
export function ecartEnCentiemes(texte: string): number | null {
  const t = texte.trim().toLowerCase().replace(/\s+/g, " ").replace(/\.$/, "");
  if (t === "") return null;
  for (const [motif, valeur] of MOTS) if (motif.test(t)) return valeur;

  const m = t.match(/^(\d+(?:[.,]\d+)?)?\s*(¼|½|¾|1\/4|1\/2|3\/4)?\s*(?:l|lg|lgs|longueurs?)?\s*(¼|½|¾|1\/4|1\/2|3\/4)?$/);
  if (m === null) return null;
  const [, entier, fractionAvant, fractionApres] = m;
  if (entier === undefined && fractionAvant === undefined && fractionApres === undefined) return null;
  if (fractionAvant !== undefined && fractionApres !== undefined) return null;
  const base = entier === undefined ? 0 : Math.round(Number(entier.replace(",", ".")) * 100);
  const fraction = FRACTIONS[fractionAvant ?? fractionApres ?? ""]!;
  if (entier !== undefined && entier.match(/[.,]/) && fraction > 0) return null;
  const total = base + fraction;
  return total > 0 && total <= 5000 ? total : null;
}

/** Écarts reconnus mais non mesurés (« loin », « distancé ») : aucune valeur. */
const NON_MESURES = /^(loin|tr[eè]s loin|distanc[eé]e?)$/;

/**
 * Lecture d'un écart saisi : une valeur en centièmes, « non mesuré », ou
 * illisible (la saisie est alors refusée).
 */
export function lireEcart(texte: string): { centiemes: number } | "non_mesure" | "illisible" {
  if (NON_MESURES.test(texte.trim().toLowerCase())) return "non_mesure";
  const c = ecartEnCentiemes(texte);
  return c === null ? "illisible" : { centiemes: c };
}
