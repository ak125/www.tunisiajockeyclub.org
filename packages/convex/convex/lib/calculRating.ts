/**
 * Calcul du rating d'un cheval, repris à l'identique de l'ancien site
 * (backend/src/rating/ifha-rating-simple.service.ts), sur décision de Fafa
 * du 22/12/2026. Ses règles n'ont jamais été validées par le club : tous les
 * nombres sont réunis dans BAREME_ANCIEN_SITE, pour être corrigés en un
 * seul endroit quand le club fournira les siens.
 */

export const VERSION_ANCIEN_SITE = "ancien-site-v1";

export const BAREME_ANCIEN_SITE = {
  /** Courses officielles prises en compte, les plus récentes. */
  coursesRetenues: 5,
  /** Points selon la place : 1re, 2e, 3e. */
  pointsPodium: [100, 85, 75],
  /** 4e et 5e : 65 − 5 × (place − 4). */
  points4e: 65,
  pasApres4e: 5,
  /** Au-delà : 60 − 2 × (place − 5), au moins 30. */
  points6eBase: 60,
  pasApres5e: 2,
  pointsMinimum: 30,
  /** Retrait par longueur d'écart au gagnant, plafonné. */
  retraitParLongueur: 2,
  retraitMaximum: 20,
  /** Poids des courses : 1 pour la plus récente, −0,1 par course, au moins 0,5. */
  poidsPlusRecente: 1,
  pasPoids: 0.1,
  poidsMinimum: 0.5,
  /** Rating sans aucune course comptée (jamais atteint : il en faut une). */
  ratingParDefaut: 50,
  /** Poids porté de référence, et points retirés par kilo au-dessus. */
  poidsReferenceKg: 55,
  pointsParKg: 2,
  /** Bonus si plus de 2 états de terrain différents. */
  bonusTerrains: 2,
  seuilTerrains: 2,
  /** Bonus de classe (catégorie contenant « group » ou « listed »). */
  bonusGroupe: 5,
  bonusListed: 3,
  /** Conversions : facteurs multiplicatifs, arrondis au dixième. */
  conversions: { france: 0.9, royaumeUni: 0.9 * 2.2, emirats: 0.9, ifha: 0.85 },
  /** Confiance : 50 + 6 par course (au plus +30), −15 si rating > 100 ou < 30, entre 20 et 95. */
  confiance: { base: 50, parCourse: 6, maxCourses: 30, extremes: 15, haut: 100, bas: 30, min: 20, max: 95 },
} as const;

export type Bareme = typeof BAREME_ANCIEN_SITE;

/** Une course officielle courue par le cheval (plus récente en premier). */
export interface Performance {
  place: number;
  /** Écart au gagnant, en centièmes de longueur ; null si inconnu. */
  ecartCentiemesLongueur: number | null;
  /** Poids porté en grammes ; null ou 0 : 55 kg retenus, comme l'ancien site. */
  poidsG: number | null;
  etatTerrain: string | null;
  categorie: string | null;
}

/** Arrondi au dixième, comme l'ancien site ; renvoyé en centièmes entiers. */
const auDixiemeEnCentiemes = (x: number) => Math.round(x * 10) * 10 + 0; // + 0 : jamais de −0

function pointsPlace(place: number, b: Bareme): number {
  if (place >= 1 && place <= 3) return b.pointsPodium[place - 1]!;
  if (place <= 5) return b.points4e - (place - 4) * b.pasApres4e;
  return Math.max(b.pointsMinimum, b.points6eBase - (place - 5) * b.pasApres5e);
}

export function calculerRating(performances: Performance[], b: Bareme = BAREME_ANCIEN_SITE) {
  const retenues = performances.slice(0, b.coursesRetenues);
  if (retenues.length === 0) return null;

  let total = 0;
  let poids = 0;
  retenues.forEach((p, i) => {
    const poidsCourse = Math.max(b.poidsMinimum, b.poidsPlusRecente - i * b.pasPoids);
    let points = pointsPlace(p.place, b);
    const longueurs = (p.ecartCentiemesLongueur ?? 0) / 100;
    if (longueurs > 0) points -= Math.min(b.retraitMaximum, longueurs * b.retraitParLongueur);
    total += points * poidsCourse;
    poids += poidsCourse;
  });
  const base = poids > 0 ? total / poids : b.ratingParDefaut;

  const kgMoyen = retenues.reduce((s, p) => s + (p.poidsG ? p.poidsG / 1000 : b.poidsReferenceKg), 0) / retenues.length;
  const terrains = new Set(retenues.map((p) => p.etatTerrain).filter(Boolean));
  const categories = retenues.map((p) => (p.categorie ?? "").toLowerCase());
  const ajustements = {
    poids: -(kgMoyen - b.poidsReferenceKg) * b.pointsParKg,
    terrain: terrains.size > b.seuilTerrains ? b.bonusTerrains : 0,
    classe: categories.some((c) => c.includes("group"))
      ? b.bonusGroupe
      : categories.some((c) => c.includes("listed"))
        ? b.bonusListed
        : 0,
  };
  const rating = base + ajustements.poids + ajustements.terrain + ajustements.classe;

  const c = b.confiance;
  let confiance = c.base + Math.min(c.maxCourses, retenues.length * c.parCourse);
  if (rating > c.haut || rating < c.bas) confiance -= c.extremes;
  confiance = Math.min(c.max, Math.max(c.min, Math.round(confiance)));

  return {
    valeurCentiemes: auDixiemeEnCentiemes(rating),
    confiance,
    coursesAnalysees: retenues.length,
    ajustementsCentiemes: {
      poids: auDixiemeEnCentiemes(ajustements.poids),
      terrain: auDixiemeEnCentiemes(ajustements.terrain),
      classe: auDixiemeEnCentiemes(ajustements.classe),
    },
    conversionsCentiemes: {
      france: auDixiemeEnCentiemes(rating * b.conversions.france),
      royaumeUni: auDixiemeEnCentiemes(rating * b.conversions.royaumeUni),
      emirats: auDixiemeEnCentiemes(rating * b.conversions.emirats),
      ifha: auDixiemeEnCentiemes(rating * b.conversions.ifha),
    },
  };
}
