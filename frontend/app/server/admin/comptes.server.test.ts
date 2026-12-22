import { describe, expect, it } from "vitest";
import { lireFormulaireCreation, lireFormulaireModification } from "./comptes.server";

const formulaire = (champs: [string, string][]) => {
  const f = new FormData();
  for (const [k, v] of champs) f.append(k, v);
  return f;
};

describe("lecture des formulaires de comptes", () => {
  it("création : identifiant en minuscules, rôle inconnu → null", () => {
    expect(lireFormulaireCreation(formulaire([["identifiant", " Sami.B "], ["nomAffiche", " Sami "], ["role", "operateur"]]))).toEqual({
      identifiant: "sami.b",
      nomAffiche: "Sami",
      role: "operateur",
    });
    expect(lireFormulaireCreation(formulaire([["role", "admin"]])).role).toBeNull();
  });

  it("modification : case décochée → inactif ; rôle et activation absents → non envoyés", () => {
    expect(
      lireFormulaireModification(formulaire([["nomAffiche", "Sami"], ["role", "membre"], ["actifAffiche", "1"]])),
    ).toEqual({ nomAffiche: "Sami", role: "membre", actif: false });
    expect(lireFormulaireModification(formulaire([["nomAffiche", "Moi"]]))).toEqual({ nomAffiche: "Moi" });
  });
});
