import { describe, expect, test } from "vitest";
import { ecartEnCentiemes, lireEcart } from "./ecarts";

describe("écarts écrits en toutes lettres", () => {
  test.each([
    ["nez", 5], ["Courte tête", 10], ["tête", 20], ["courte encolure", 25], ["encolure", 30],
    ["ex æquo", 0], ["1 L", 100], ["1 L ½", 150], ["1 L 1/2", 150], ["½ L", 50], ["3/4 L", 75],
    ["2,5 L", 250], ["10 longueurs", 1000], ["1 ¾", 175],
  ])("« %s » = %i centièmes", (texte, attendu) => {
    expect(ecartEnCentiemes(texte)).toBe(attendu);
  });

  test.each(["", "beaucoup", "L", "2,5 L ½", "½ L ½", "80 L"])("« %s » est illisible", (texte) => {
    expect(ecartEnCentiemes(texte)).toBeNull();
  });

  test("« loin » est reconnu mais non mesuré", () => {
    expect(lireEcart("loin")).toBe("non_mesure");
    expect(lireEcart("Distancé")).toBe("non_mesure");
    expect(lireEcart("zz")).toBe("illisible");
    expect(lireEcart("2 L")).toEqual({ centiemes: 200 });
  });
});
