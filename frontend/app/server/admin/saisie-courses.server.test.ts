import { describe, expect, it } from "vitest";
import { lireFormulaireArrivee, lireFormulaireCourse, lireFormulairePartants } from "./saisie-courses.server";

const formulaire = (champs: [string, string][]) => {
  const f = new FormData();
  for (const [k, v] of champs) f.append(k, v);
  return f;
};

describe("lecture des formulaires de saisie", () => {
  it("fiche : nombres convertis, virgule acceptée, saisie illisible transmise pour être refusée", () => {
    const corps = lireFormulaireCourse(
      formulaire([
        ["nom", " Prix de Tunis "],
        ["numero", "3"],
        ["allocationDinars", "1500,5"],
        ["distanceMetres", "deux mille"],
        ["partantsMax", ""],
      ]),
    );
    expect(corps).toEqual({ nom: "Prix de Tunis", numero: 3, allocationDinars: 1500.5, distanceMetres: "deux mille", partantsMax: null });
  });

  it("fiche : un champ désactivé (absent) n'est pas envoyé", () => {
    expect(Object.keys(lireFormulaireCourse(formulaire([["nom", "Prix"]])))).toEqual(["nom"]);
  });

  it("partants : lignes sans cheval ignorées, ordre conservé", () => {
    const { partants } = lireFormulairePartants(
      formulaire([
        ["partants.0.chevalId", "h1"],
        ["partants.0.numero", "1"],
        ["partants.0.jockeyId", ""],
        ["partants.1.chevalId", ""],
        ["partants.1.numero", "2"],
        ["partants.2.chevalId", "h3"],
        ["partants.2.numero", "3"],
        ["partants.2.nonPartant", "on"],
        ["partants.2.motifNonPartant", "Boiterie"],
      ]),
    );
    expect(partants).toEqual([
      { chevalId: "h1", jockeyId: null, numero: 1, corde: null, poidsKg: null, nonPartant: false, motifNonPartant: "" },
      { chevalId: "h3", jockeyId: null, numero: 3, corde: null, poidsKg: null, nonPartant: true, motifNonPartant: "Boiterie" },
    ]);
  });

  it("arrivée : seuls les chevaux avec une place sont envoyés, avec le motif", () => {
    const corps = lireFormulaireArrivee(
      formulaire([
        ["arrivee.chevalId", "h1"],
        ["arrivee.h1.place", "1"],
        ["arrivee.h1.tempsSecondes", "95,4"],
        ["arrivee.chevalId", "h2"],
        ["arrivee.h2.place", ""],
        ["arrivee.chevalId", "h3"],
        ["arrivee.h3.place", "1"],
        ["arrivee.h3.disqualifie", "on"],
        ["arrivee.h3.motifDisqualification", "Gêne"],
        ["motif", "Erreur de saisie"],
      ]),
    );
    expect(corps).toEqual({
      arrivee: [
        { chevalId: "h1", place: 1, disqualifie: false, motifDisqualification: "", tempsSecondes: 95.4, longueurs: null },
        { chevalId: "h3", place: 1, disqualifie: true, motifDisqualification: "Gêne", tempsSecondes: null, longueurs: null },
      ],
      motif: "Erreur de saisie",
    });
  });
});
