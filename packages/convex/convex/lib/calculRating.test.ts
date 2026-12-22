import { describe, expect, test } from "vitest";
import { kgParLongueur, valeurCheval, valeursCourse, type LigneArrivee } from "./calculRating";

const ligne = (cle: string, p: Partial<LigneArrivee<string>>): LigneArrivee<string> => ({
  cle, place: null, ecartCentiemes: null, poidsG: 57_000, valeurAvantCentiemes: null, ...p,
});

describe("barème France Galop (Guide des handicaps 2026)", () => {
  test.each([
    [1000, "plat", 2], [1200, "plat", 2], [1400, "plat", 1.5], [1600, "plat", 1], [2000, "plat", 1],
    [2400, "plat", 1 / 1.5], [2800, "plat", 0.5], [3200, "plat", 0.4],
    [3500, "obstacle", 0.5], [4200, "obstacle", 1 / 3.5], [5000, "obstacle", 0.2],
  ] as const)("%i m en %s : %d kg par longueur", (distance, piste, kg) => {
    expect(kgParLongueur(distance, piste)).toBeCloseTo(kg, 10);
  });
});

describe("valeurs course", () => {
  test("sans cheval de référence : le gagnant reçoit son poids, les autres perdent l'écart en kilos", () => {
    // 1 600 m : 1 kg par longueur. 2e à 2 L, 3e à 1 L ½ du 2e (3,5 L du gagnant), 4e ex æquo avec le 3e.
    const v = valeursCourse([
      ligne("a", { place: 1, poidsG: 58_000 }),
      ligne("b", { place: 2, ecartCentiemes: 200, poidsG: 56_000 }),
      ligne("c", { place: 3, ecartCentiemes: 150, poidsG: 60_000 }),
      ligne("d", { place: 3, ecartCentiemes: 0, poidsG: 55_000 }),
      ligne("e", {}),
    ], 1600, "plat");
    expect(Object.fromEntries(v)).toEqual({ a: 5800, b: 5400, c: 5650, d: 5150 });
  });

  test("porter plus lourd à écart égal donne une valeur plus haute", () => {
    const v = valeursCourse([
      ligne("lourd", { place: 1, poidsG: 60_000 }),
      ligne("leger", { place: 1, poidsG: 54_000 }),
    ], 1600, "plat");
    expect(v.get("lourd")! - v.get("leger")!).toBe(600);
  });

  test("le niveau de la course vient des chevaux qui avaient déjà une valeur (médiane)", () => {
    // Brutes : a 58, b 56, c 54 kg. Valeurs avant : b 40, c 39 → écarts −16 et −15 → niveau −15,5.
    const v = valeursCourse([
      ligne("a", { place: 1, poidsG: 58_000 }),
      ligne("b", { place: 2, ecartCentiemes: 200, poidsG: 58_000, valeurAvantCentiemes: 4000 }),
      ligne("c", { place: 3, ecartCentiemes: 200, poidsG: 58_000, valeurAvantCentiemes: 3900 }),
    ], 2000, "plat");
    expect(Object.fromEntries(v)).toEqual({ a: 4250, b: 4050, c: 3850 });
  });

  test("à 1 200 m, la même longueur coûte deux fois plus qu'à 2 000 m", () => {
    const lignes = [ligne("a", { place: 1 }), ligne("b", { place: 2, ecartCentiemes: 300 })];
    expect(valeursCourse(lignes, 1200, "plat").get("b")).toBe(5100);
    expect(valeursCourse(lignes, 2000, "plat").get("b")).toBe(5400);
  });

  test("après un écart non mesuré, pas de valeur ; sans poids, pas de valeur", () => {
    const v = valeursCourse([
      ligne("a", { place: 1 }),
      ligne("b", { place: 2, ecartCentiemes: 100, poidsG: null }),
      ligne("c", { place: 3, ecartCentiemes: null }),
      ligne("d", { place: 4, ecartCentiemes: 100 }),
    ], 1600, "plat");
    expect([...v.keys()]).toEqual(["a"]);
  });
});

describe("valeur du cheval", () => {
  test("rien avant 3 performances", () => {
    expect(valeurCheval([5000, 5200])).toBeNull();
  });
  test("moyenne des 2 meilleures des 3 dernières, au demi-kilo", () => {
    expect(valeurCheval([4000, 4550, 4200, 6000])).toBe(4400); // (45,5 + 42) / 2 = 43,75 → 44
  });
});
