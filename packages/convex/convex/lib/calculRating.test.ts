import { describe, expect, test } from "vitest";
import { calculerRating, type Performance } from "./calculRating";

const perf = (p: Partial<Performance>): Performance => ({
  place: 1,
  ecartCentiemesLongueur: null,
  poidsG: null,
  etatTerrain: null,
  categorie: null,
  ...p,
});

describe("calcul de l'ancien site, repris à l'identique", () => {
  test("une victoire à 57 kg : 100 − 2 × 2 kg = 96,0", () => {
    expect(calculerRating([perf({ poidsG: 57_000 })])).toEqual({
      valeurCentiemes: 9600,
      confiance: 56,
      coursesAnalysees: 1,
      ajustementsCentiemes: { poids: -400, terrain: 0, classe: 0 },
      conversionsCentiemes: { france: 8640, royaumeUni: 19010, emirats: 8640, ifha: 8160 },
    });
  });

  test("moyenne pondérée, écart en longueurs, bonus de terrain et de classe", () => {
    // Points : 85 − 2×1,5 = 82 (poids 1) ; 75 (0,9) ; 30 (0,8, 20e place) → 173,5/2,7 = 64,26…
    const r = calculerRating([
      perf({ place: 2, ecartCentiemesLongueur: 150, etatTerrain: "bon", categorie: "Listed" }),
      perf({ place: 3, etatTerrain: "souple" }),
      perf({ place: 20, etatTerrain: "lourd", categorie: "Group 3" }),
    ]);
    // 64,26 + 2 (trois terrains) + 5 (groupe) = 71,26 → 71,3
    expect(r?.valeurCentiemes).toBe(7130);
    expect(r?.ajustementsCentiemes).toEqual({ poids: 0, terrain: 200, classe: 500 });
    expect(r?.confiance).toBe(68);
  });

  test("seules les 5 plus récentes comptent ; aucune course : pas de rating", () => {
    const six = [1, 1, 1, 1, 1, 20].map((place) => perf({ place }));
    expect(calculerRating(six)?.valeurCentiemes).toBe(10000);
    expect(calculerRating(six)?.coursesAnalysees).toBe(5);
    expect(calculerRating([])).toBeNull();
  });

  test("4e, 5e et retrait plafonné à 20 points", () => {
    expect(calculerRating([perf({ place: 4 })])?.valeurCentiemes).toBe(6500);
    expect(calculerRating([perf({ place: 5 })])?.valeurCentiemes).toBe(6000);
    expect(calculerRating([perf({ place: 2, ecartCentiemesLongueur: 5000 })])?.valeurCentiemes).toBe(6500);
  });
});
