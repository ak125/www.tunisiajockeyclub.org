import { describe, expect, it } from "vitest";
import { convexFactice, panne } from "~/server/lecture/convex-factice";
import { formaterTemps, lireFichePourPage, versPageCourse, type FicheCourseConvex } from "./fiche-course.server";

const partant = (p: Partial<FicheCourseConvex["partants"][number]>): FicheCourseConvex["partants"][number] => ({
  dossard: 1,
  statut: "couru",
  placeOfficielle: null,
  exAequo: false,
  tempsMs: null,
  ecartTexte: null,
  ecartCentiemesLongueur: null,
  chevalNom: "TEST Cheval",
  jockeyNom: null,
  ...p,
});

const fiche: FicheCourseConvex = {
  id: "c1" as FicheCourseConvex["id"],
  numero: 1,
  nom: "TEST Prix Un",
  statut: "officielle",
  date: "2026-12-20",
  heureDepart: "14:35",
  distanceM: 1600,
  type: null,
  categorie: "Pur Sang Arabe",
  conditions: null,
  allocationMillimes: 12_000_000,
  partantsMax: 12,
  hippodrome: { nom: "TEST Hippodrome", ville: "Tunis" },
  partants: [
    partant({ dossard: 2, placeOfficielle: 2, chevalNom: "TEST B", ecartTexte: "courte tête", exAequo: true }),
    partant({ dossard: 1, placeOfficielle: 1, chevalNom: "TEST A", jockeyNom: "TEST Jockey", tempsMs: 98_420 }),
    partant({ dossard: 3, placeOfficielle: 2, chevalNom: "TEST C", exAequo: true }),
    partant({ dossard: 4, statut: "disqualifie", chevalNom: "TEST D" }),
    partant({ dossard: 5, statut: "non_partant", chevalNom: "TEST E" }),
  ],
};

describe("fiche d'une course", () => {
  it("course officielle : classés, ex æquo, disqualifié en dernier, allocation en dinars", () => {
    const page = versPageCourse(fiche);
    expect(page.course).toMatchObject({ status: "finished", prizeMoney: 12_000, participantCount: 4, date: "2026-12-20T14:35:00+01:00" });
    expect(page.results.map((r) => [r.position, r.horseName, r.gap])).toEqual([
      [1, "TEST A", "Gagnant"],
      [2, "TEST B", "courte tête (ex æquo)"],
      [2, "TEST C", "Ex æquo"],
      [0, "TEST D", "Disqualifié"],
    ]);
    expect(page.results[0]?.time).toBe("1'38''42");
  });

  it("arrivée pas encore officielle : aucun résultat publié", () => {
    const page = versPageCourse({ ...fiche, statut: "declaree" });
    expect(page.course.status).toBe("finished");
    expect(page.results).toEqual([]);
  });

  it("trois issues : ok, introuvable, indisponible", async () => {
    expect((await lireFichePourPage("c1", convexFactice({ "courses:fichePublique": fiche }).d)).etat).toBe("ok");
    expect(await lireFichePourPage("c1", convexFactice({ "courses:fichePublique": null }).d)).toEqual({
      etat: "introuvable",
    });
    expect(await lireFichePourPage("../admin", convexFactice({}).d)).toEqual({ etat: "introuvable" });
    expect(await lireFichePourPage("c1", convexFactice({ "courses:fichePublique": panne }).d)).toMatchObject({
      etat: "indisponible",
    });
  });

  it("temps au format des programmes", () => {
    expect(formaterTemps(130_000)).toBe("2'10''00");
  });
});
