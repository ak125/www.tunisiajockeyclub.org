import { describe, expect, test } from "vitest";
import { convexActifPourCourses, formaterTemps, versPageCourse, type FicheCourseConvex } from "./courses-convex.server";

const fiche: FicheCourseConvex = {
  id: "c1", numero: 1, nom: "TEST Prix", statut: "officielle", date: "2026-12-20", heureDepart: "14:35",
  distanceM: 1600, type: null, categorie: "Pur Sang Arabe", conditions: null, allocationMillimes: 12_000_500,
  partantsMax: 12, hippodrome: { nom: "TEST Hippodrome", ville: "TEST Ville" },
  partants: [
    { dossard: 3, statut: "couru", placeOfficielle: 2, exAequo: true, tempsMs: null, ecartTexte: "courte tête", ecartCentiemesLongueur: null, chevalNom: "C", jockeyNom: null },
    { dossard: 1, statut: "couru", placeOfficielle: 1, exAequo: false, tempsMs: 98_420, ecartTexte: null, ecartCentiemesLongueur: null, chevalNom: "A", jockeyNom: "TEST J" },
    { dossard: 2, statut: "couru", placeOfficielle: 2, exAequo: true, tempsMs: null, ecartTexte: null, ecartCentiemesLongueur: 150, chevalNom: "B", jockeyNom: null },
    { dossard: 4, statut: "non_partant", placeOfficielle: null, exAequo: false, tempsMs: null, ecartTexte: null, ecartCentiemesLongueur: null, chevalNom: "D", jockeyNom: null },
  ],
};

describe("pilote Convex de la page course", () => {
  test("désactivé par défaut", () => {
    expect(convexActifPourCourses({})).toBe(false);
    expect(convexActifPourCourses({ SOURCE_COURSES: "convex" })).toBe(false);
    expect(convexActifPourCourses({ SOURCE_COURSES: "convex", CONVEX_URL: "https://x.convex.cloud" })).toBe(true);
  });

  test("convertit vers la forme de la page sans perdre de précision", () => {
    const page = versPageCourse(fiche);
    expect(page.course).toMatchObject({
      status: "finished", prizeMoney: 12_000.5, participantCount: 3, date: "2026-12-20T14:35:00+01:00",
      racecourse: { name: "TEST Hippodrome", location: "TEST Ville" },
    });
    expect(page.results.map((r) => [r.position, r.horseName, r.gap])).toEqual([
      [1, "A", "Gagnant"], [2, "B", "1.5L"], [2, "C", "courte tête"],
    ]);
    expect(page.results[0]!.time).toBe("1'38''42");
  });

  test("une course programmée n'a pas de résultats", () => {
    expect(versPageCourse({ ...fiche, statut: "programmee" }).results).toEqual([]);
  });

  test("format des temps", () => {
    expect(formaterTemps(130_000)).toBe("2'10''00");
  });
});
