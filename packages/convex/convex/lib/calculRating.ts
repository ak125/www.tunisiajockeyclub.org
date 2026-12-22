/**
 * Valeur handicap d'un cheval, en kilos, selon la méthode décrite par France
 * Galop dans son Guide des handicaps 2026 : chaque performance reçoit une
 * « valeur course » qui tient compte du poids porté et des écarts à
 * l'arrivée, convertis en kilos selon la distance. Remplace la formule de
 * l'ancien site (décision de Fafa du 22/12/2026), dont les points par place
 * et les conversions n'avaient aucune source.
 *
 * Source du barème : France Galop, Guide des handicaps 2026, p. 6
 * https://www.france-galop.com/sites/default/files/2026-03/france_galop_guide-des-handicaps_2026_hd.pdf
 *
 * Le guide ne fixe ni le choix du niveau de la course, ni le passage des
 * valeurs course à la valeur du cheval : ces deux règles sont des choix de
 * ce module, réunis dans BAREME et décrits dans docs/RATINGS.md, à faire
 * valider par le club.
 */

export const VERSION_BAREME = "kg-france-galop-2026-v1";

/** Kilos par longueur, jusqu'à une distance (incluse). */
type Tranche = readonly [jusquAM: number, kgParLongueur: number];

export const BAREME = {
  plat: [
    [1250, 2], // 1 000 à 1 200 m : 2 kg par longueur
    [1575, 1.5], // 1 300 à 1 550 m : 1,5 kg
    [2050, 1], // 1 600 à 2 000 m : 1 kg (référence : 2 000 m, bon terrain)
    [2450, 1 / 1.5], // 2 100 à 2 400 m : 1 kg pour 1,5 longueur
    [3050, 1 / 2], // 2 500 à 3 000 m : 1 kg pour 2 longueurs
    [Infinity, 1 / 2.5], // 3 100 m et plus : 1 kg pour 2,5 longueurs
  ] as readonly Tranche[],
  obstacle: [
    [3850, 1 / 2], // jusqu'à 3 800 m : 1 kg pour 2 longueurs
    [4450, 1 / 3.5], // 3 900 à 4 400 m : 1 kg pour 3,5 longueurs
    [Infinity, 1 / 5], // 4 500 m et plus : 1 kg pour 5 longueurs
  ] as readonly Tranche[],
  /** Valeurs arrondies au demi-kilo, comme les valeurs publiées par France Galop. */
  pasCentiemes: 50,
  /** France Galop et la BHA : un cheval est généralement qualifié après 3 performances. */
  performancesMinimum: 3,
  /** Choix : la valeur du cheval est la moyenne des 2 meilleures de ses 3 dernières valeurs course. */
  dernieresRetenues: 3,
  meilleuresRetenues: 2,
} as const;

export type Piste = "plat" | "obstacle";

export function kgParLongueur(distanceM: number, piste: Piste): number {
  const tranches = BAREME[piste];
  for (const [jusquA, kg] of tranches) if (distanceM <= jusquA) return kg;
  return tranches[tranches.length - 1]![1];
}

/** Arrondi au demi-kilo, sans jamais rendre −0. */
const auPas = (centiemes: number) => Math.round(centiemes / BAREME.pasCentiemes) * BAREME.pasCentiemes + 0;

/** Une ligne de l'arrivée officielle d'une course. */
export interface LigneArrivee<K> {
  cle: K;
  /** Place officielle ; null si non classé (aucune valeur course). */
  place: number | null;
  /** Écart au cheval classé juste avant, en centièmes de longueur ; null si non mesuré. */
  ecartCentiemes: number | null;
  poidsG: number | null;
  /** Valeur publiée du cheval avant la course, en centièmes de kilo ; null s'il n'en a pas. */
  valeurAvantCentiemes: number | null;
}

/**
 * Valeurs course (centièmes de kilo) des chevaux classés.
 *
 * 1. Performance brute = poids porté − écart cumulé au gagnant × kg par longueur.
 * 2. Niveau de la course : la médiane, sur les chevaux qui avaient déjà une
 *    valeur, de (valeur avant la course − performance brute). Sans aucun
 *    cheval de référence, le niveau est 0 : le gagnant reçoit le poids qu'il a
 *    porté.
 * 3. Valeur course = performance brute + niveau, au demi-kilo.
 *
 * Un cheval sans poids connu n'a pas de valeur course. Après un écart non
 * mesuré (« loin »), plus aucun cheval n'en a : on ne devine pas.
 */
export function valeursCourse<K>(lignes: LigneArrivee<K>[], distanceM: number, piste: Piste): Map<K, number> {
  const kgL = kgParLongueur(distanceM, piste);
  const classes = lignes.filter((l) => l.place !== null).sort((a, b) => a.place! - b.place!);
  const brutes: { ligne: LigneArrivee<K>; brute: number }[] = [];
  let cumul: number | null = 0;
  let placePrecedente: number | null = null;
  for (const l of classes) {
    // Un ex æquo est à la même distance que le cheval qui partage sa place.
    if (placePrecedente !== null && l.place !== placePrecedente) {
      cumul = cumul === null || l.ecartCentiemes === null ? null : cumul + l.ecartCentiemes;
    }
    placePrecedente = l.place;
    if (cumul === null || l.poidsG === null || l.poidsG <= 0) continue;
    // Poids en grammes → centièmes de kilo ; écart en centièmes de longueur × kg par longueur.
    brutes.push({ ligne: l, brute: l.poidsG / 10 - cumul * kgL });
  }
  const ecartsReference = brutes
    .filter((b) => b.ligne.valeurAvantCentiemes !== null)
    .map((b) => b.ligne.valeurAvantCentiemes! - b.brute)
    .sort((a, b) => a - b);
  const niveau = ecartsReference.length === 0 ? 0 : mediane(ecartsReference);
  return new Map(brutes.map((b) => [b.ligne.cle, auPas(b.brute + niveau)]));
}

function mediane(triees: number[]): number {
  const m = Math.floor(triees.length / 2);
  return triees.length % 2 === 1 ? triees[m]! : (triees[m - 1]! + triees[m]!) / 2;
}

/**
 * Valeur du cheval à partir de ses valeurs course, de la plus récente à la
 * plus ancienne : null avant 3 performances, sinon la moyenne des 2
 * meilleures des 3 dernières, au demi-kilo.
 */
export function valeurCheval(valeursCourse: number[]): number | null {
  if (valeursCourse.length < BAREME.performancesMinimum) return null;
  const meilleures = valeursCourse
    .slice(0, BAREME.dernieresRetenues)
    .sort((a, b) => b - a)
    .slice(0, BAREME.meilleuresRetenues);
  return auPas(meilleures.reduce((s, x) => s + x, 0) / meilleures.length);
}
