import { describe, expect, it } from "vitest";
import { lireFormulaireReferentiel } from "./referentiels.server";

const formulaire = (champs: [string, string][]) => {
  const f = new FormData();
  for (const [k, v] of champs) f.append(k, v);
  return f;
};

describe("lecture des formulaires de référentiels", () => {
  it("cheval : textes nettoyés, choix et références vides → null, case non cochée → false", () => {
    const corps = lireFormulaireReferentiel(
      "chevaux",
      formulaire([
        ["nom", " Étoile du Sud "],
        ["immatriculation", "TN-2020-001"],
        ["dateNaissance", "2020-04-01"],
        ["sexe", ""],
        ["proprietaireId", "p1"],
        ["entraineurId", ""],
      ]),
    );
    expect(corps).toMatchObject({
      nom: "Étoile du Sud",
      immatriculation: "TN-2020-001",
      dateNaissance: "2020-04-01",
      sexe: null,
      robe: "",
      proprietaireId: "p1",
      entraineurId: null,
      actif: false,
    });
  });

  it("jockey : nombre avec virgule, saisie illisible transmise, case cochée", () => {
    const corps = lireFormulaireReferentiel(
      "jockeys",
      formulaire([
        ["nom", "Ben Ali"],
        ["licence", "J-12"],
        ["poidsKg", "52,5"],
        ["tailleCm", "grand"],
        ["actif", "on"],
      ]),
    );
    expect(corps).toMatchObject({ poidsKg: 52.5, tailleCm: "grand", actif: true, prenom: "" });
  });

  it("hippodrome : pas de case actif, capacité vide → null", () => {
    const corps = lireFormulaireReferentiel("hippodromes", formulaire([["nom", "Ksar Saïd"], ["code", "KSR"], ["capacite", ""]]));
    expect(corps).toEqual({ nom: "Ksar Saïd", code: "KSR", ville: "", typePiste: "", capacite: null });
  });
});
