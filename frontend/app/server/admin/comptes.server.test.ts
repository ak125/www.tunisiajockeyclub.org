import { describe, expect, it } from "vitest";
import { lireFormulaireCreation, lireFormulaireModification } from "./comptes.server";

const formulaire = (champs: [string, string][]) => {
  const f = new FormData();
  for (const [k, v] of champs) f.append(k, v);
  return f;
};

describe("lecture des formulaires de comptes", () => {
  it("création : champs nettoyés", () => {
    expect(lireFormulaireCreation(formulaire([["email", " a@b.tn "], ["role", "operator"]]))).toEqual({
      email: "a@b.tn",
      prenom: "",
      nom: "",
      role: "operator",
    });
  });

  it("modification : case décochée → inactif ; rôle et activation absents → non envoyés", () => {
    expect(
      lireFormulaireModification(formulaire([["prenom", "Sami"], ["nom", ""], ["role", "member"], ["actifAffiche", "1"]])),
    ).toEqual({ prenom: "Sami", nom: "", role: "member", actif: false });
    expect(lireFormulaireModification(formulaire([["prenom", "Moi"], ["nom", "Admin"]]))).toEqual({
      prenom: "Moi",
      nom: "Admin",
    });
  });
});
