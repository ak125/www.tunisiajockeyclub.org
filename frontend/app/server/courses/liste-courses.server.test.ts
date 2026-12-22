import { describe, expect, it } from "vitest";
import { convexFactice, panne } from "~/server/lecture/convex-factice";
import { lireAccueil, lireListeCourses, lireParametres } from "./liste-courses.server";

const ligne = {
  id: "c1",
  numero: 1,
  nom: "TEST Prix Un",
  date: "2026-01-10",
  heureDepart: "14:00",
  statut: "officielle",
  distanceM: 1600,
  hippodrome: "TEST Hippodrome Nord",
  partants: 3,
  gagnant: "TEST Charlie",
};
const MAINTENANT = new Date("2026-12-22T10:00:00Z");

describe("liste des courses", () => {
  it("transmet le filtre, la suite et le jour de Tunis", async () => {
    const { d, appels } = convexFactice({
      "publiques:listeCourses": { page: [ligne], isDone: false, continueCursor: "abc" },
    });
    const r = await lireListeCourses(new URL("https://site.test/courses?statut=terminees&suite=xyz"), d, MAINTENANT);
    expect(appels[0]?.args).toEqual({
      filtre: "terminees",
      aujourdhui: "2026-12-22",
      paginationOpts: { numItems: 20, cursor: "xyz" },
    });
    expect(r).toMatchObject({ etat: "ok", suite: "abc", debut: false, filtre: "terminees" });
    if (r.etat === "ok")
      expect(r.courses[0]).toMatchObject({
        nom: "TEST Prix Un",
        gagnant: "TEST Charlie",
        depart: "2026-01-10T14:00:00+01:00",
        sansHeure: false,
      });
  });

  it("liste vide et dernière page : réponse normale", async () => {
    const { d } = convexFactice({ "publiques:listeCourses": { page: [], isDone: true, continueCursor: "" } });
    expect(await lireListeCourses(new URL("https://site.test/courses"), d, MAINTENANT)).toEqual({
      etat: "ok",
      courses: [],
      suite: null,
      debut: true,
      filtre: null,
    });
  });

  it("panne : indisponible, aucune course inventée", async () => {
    const { d } = convexFactice({ "publiques:listeCourses": panne });
    expect(await lireListeCourses(new URL("https://site.test/courses"), d, MAINTENANT)).toEqual({ etat: "indisponible" });
  });

  it("paramètres inconnus ignorés", () => {
    expect(lireParametres(new URL("https://site.test/courses?statut=pirate&suite=%3Cscript%3E"))).toEqual({
      curseur: null,
      filtre: null,
    });
  });
});

describe("accueil", () => {
  const chiffres = {
    jourTunis: "2026-12-22",
    coursesDuJour: 0,
    coursesAVenir: 2,
    jockeysActifs: 4,
    chevauxActifs: 10,
    annee: 2026,
    dotationsAnneeMillimes: 12_500_000,
    plafond: 5000,
  };

  it("convertit les dotations en dinars", async () => {
    const { d } = convexFactice({ "publiques:accueil": { aVenir: [], resultats: [ligne], chiffres } });
    const r = await lireAccueil(d, MAINTENANT);
    expect(r).toMatchObject({ etat: "ok", chiffres: { dotationsAnnee: 12_500, coursesAVenir: 2 } });
  });

  it("panne : toute la section est indisponible", async () => {
    const { d } = convexFactice({ "publiques:accueil": panne });
    expect(await lireAccueil(d, MAINTENANT)).toEqual({ etat: "indisponible" });
  });
});
