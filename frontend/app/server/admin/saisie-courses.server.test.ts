import { describe, expect, it } from "vitest";
import  { type Partant } from "~/shared/admin/saisie-courses";
import { lireFormulaireArrivee, lireFormulaireCourse, lireFormulairePartants } from "./saisie-courses.server";

const formulaire = (champs: [string, string][]) => {
  const f = new FormData();
  for (const [k, v] of champs) f.append(k, v);
  return f;
};

const partant = (id: string, statut: Partant["statut"], dossard: number): Partant =>
  ({
    partantId: id,
    chevalId: `c-${id}`,
    cheval: `TEST ${id}`,
    jockeyId: null,
    jockey: null,
    dossard,
    corde: null,
    poidsG: null,
    statut,
    placeArrivee: null,
    exAequo: false,
    tempsMs: null,
    ecartTexte: null,
    motif: statut === "non_partant" ? "Boiterie" : null,
  }) as unknown as Partant;

describe("lecture des formulaires de saisie", () => {
  it("fiche : décimales converties en millimes sans arrondi, champs vides omis", () => {
    const r = lireFormulaireCourse(
      formulaire([
        ["hippodromeId", "h1"],
        ["date", "2026-12-20"],
        ["nom", " Prix de Tunis "],
        ["numero", "3"],
        ["distanceM", "1600"],
        ["allocation", "1 500,5"],
        ["piste", "plat"],
        ["partantsMax", ""],
      ]),
    );
    expect(r).toEqual({
      ok: true,
      valeurs: expect.objectContaining({ nom: "Prix de Tunis", numero: 3, distanceM: 1600, allocationMillimes: 1_500_500, piste: "plat" }),
    });
    expect(r.ok && r.valeurs.partantsMax).toBeUndefined();
  });

  it("fiche : saisie illisible refusée avec le libellé du champ", () => {
    const r = lireFormulaireCourse(
      formulaire([["hippodromeId", "h1"], ["date", "2026-12-20"], ["numero", "1"], ["distanceM", "deux mille"], ["allocation", "1,2345"]]),
    );
    expect(r).toEqual({ ok: false, erreurs: ["Distance : nombre entier attendu.", "Allocation : nombre attendu (trois décimales au plus)."] });
  });

  it("partants : lignes sans cheval ignorées, poids en grammes", () => {
    const r = lireFormulairePartants(
      formulaire([
        ["partants.0.chevalId", "c1"],
        ["partants.0.dossard", "1"],
        ["partants.0.poids", "56,5"],
        ["partants.1.chevalId", ""],
        ["partants.2.chevalId", "c3"],
        ["partants.2.dossard", "3"],
        ["partants.2.jockeyId", "j3"],
        ["partants.2.nonPartant", "on"],
        ["partants.2.motif", "Boiterie"],
      ]),
    );
    expect(r).toEqual({
      ok: true,
      valeurs: {
        partants: [
          { chevalId: "c1", jockeyId: undefined, dossard: 1, corde: undefined, poidsG: 56_500, nonPartant: false, motif: undefined },
          { chevalId: "c3", jockeyId: "j3", dossard: 3, corde: undefined, poidsG: undefined, nonPartant: true, motif: "Boiterie" },
        ],
      },
    });
  });

  it("arrivée : une ligne par partant, non-partants repris, temps en millisecondes", () => {
    const r = lireFormulaireArrivee(
      formulaire([
        ["arrivee.p1.issue", "couru"],
        ["arrivee.p1.place", "1"],
        ["arrivee.p1.temps", "95,4"],
        ["arrivee.p2.issue", "non_classe"],
        ["arrivee.p2.motif", "Tombé"],
        ["motif", "Erreur de saisie"],
      ]),
      [partant("p1", "declare", 1), partant("p2", "declare", 2), partant("p3", "non_partant", 3)],
    );
    expect(r).toEqual({
      ok: true,
      valeurs: {
        lignes: [
          { partantId: "p1", statut: "couru", placeArrivee: 1, tempsMs: 95_400, ecartTexte: undefined, motif: undefined },
          { partantId: "p2", statut: "non_classe", placeArrivee: undefined, tempsMs: undefined, ecartTexte: undefined, motif: "Tombé" },
          { partantId: "p3", statut: "non_partant", motif: "Boiterie" },
        ],
        motif: "Erreur de saisie",
      },
    });
  });

  it("arrivée : une issue inconnue est refusée", () => {
    const r = lireFormulaireArrivee(formulaire([["arrivee.p1.issue", "gagne"]]), [partant("p1", "declare", 1)]);
    expect(r).toEqual({ ok: false, erreurs: ["N° 1 TEST p1 : choisissez une issue."] });
  });
});
