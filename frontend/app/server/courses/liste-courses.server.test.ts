import { describe, expect, it } from "vitest";
import { lireAccueil, lireListeCourses, lireParametres, versChiffres, versLigne } from "./liste-courses.server";

const ligne = {
  id: "00000000-0000-4000-8006-000000000001",
  name: "TEST Prix Un",
  raceNumber: 1,
  date: "2026-01-10T13:00:00.000Z",
  status: "completed",
  distanceMeters: 1600,
  racecourse: { name: "TEST Hippodrome Nord" },
  participantCount: 3,
  winner: { name: "TEST Charlie" },
};

function api(corps: unknown, status = 200) {
  const appels: string[] = [];
  const f = (async (url: URL) => {
    appels.push(String(url));
    return new Response(JSON.stringify(corps), { status });
  }) as unknown as typeof fetch;
  return { f, appels };
}

describe("liste des courses", () => {
  it("lit la liste réelle et transmet page et filtre", async () => {
    const { f, appels } = api({ courses: [ligne], totalItems: 1, totalPages: 1 });
    const r = await lireListeCourses(new URL("https://site.test/courses?page=2&statut=terminees"), {
      fetch: f,
      apiUrl: "http://api.test",
    });
    expect(appels[0]).toBe("http://api.test/api/courses?page=2&limit=20&status=completed");
    expect(r).toMatchObject({ etat: "ok", page: 2, total: 1, filtre: "terminees" });
    if (r.etat === "ok") expect(r.courses[0]).toMatchObject({ nom: "TEST Prix Un", gagnant: "TEST Charlie" });
  });

  it("liste vide : réponse normale, pas une panne", async () => {
    const { f } = api({ courses: [], totalItems: 0, totalPages: 0 });
    const r = await lireListeCourses(new URL("https://site.test/courses"), { fetch: f });
    expect(r).toMatchObject({ etat: "ok", courses: [], total: 0, pages: 1 });
  });

  it("API en erreur, injoignable ou incohérente : indisponible, rien d'inventé", async () => {
    const enPanne = (async () => {
      throw new TypeError("fetch failed");
    }) as unknown as typeof fetch;
    const url = new URL("https://site.test/courses");
    expect(await lireListeCourses(url, { fetch: api({}, 503).f })).toEqual({ etat: "indisponible" });
    expect(await lireListeCourses(url, { fetch: enPanne })).toEqual({ etat: "indisponible" });
    expect(await lireListeCourses(url, { fetch: api({ courses: "x" }).f })).toEqual({ etat: "indisponible" });
    expect(await lireListeCourses(url, { fetch: api({ courses: [{ id: "x" }] }).f })).toEqual({
      etat: "indisponible",
    });
  });

  it("paramètres invalides ramenés à des valeurs sûres", () => {
    expect(lireParametres(new URL("https://s.test/courses?page=-3&statut=pirate"))).toEqual({ page: 1, filtre: null });
    expect(lireParametres(new URL("https://s.test/courses?page=abc"))).toEqual({ page: 1, filtre: null });
  });

  it("date invalide affichée comme absente, pas comme une date fausse", () => {
    expect(versLigne({ ...ligne, date: null })?.depart).toBeNull();
    expect(versLigne({ ...ligne, date: "Invalid Date" })?.depart).toBeNull();
  });
});

describe("accueil", () => {
  const chiffres = {
    jourTunis: "2026-12-19",
    coursesDuJour: 0,
    coursesAVenir: 1,
    jockeysActifs: 3,
    chevauxActifs: 3,
    annee: 2026,
    dotationsAnnee: null,
  };
  function routeur(reponses: Record<string, unknown>) {
    return (async (url: URL) => {
      const r = reponses[url.pathname];
      if (r === undefined) throw new TypeError("fetch failed");
      return new Response(JSON.stringify(r), { status: 200 });
    }) as unknown as typeof fetch;
  }

  it("courses et chiffres réels", async () => {
    const r = await lireAccueil({
      fetch: routeur({
        "/api/courses/upcoming": [],
        "/api/courses/recent-results": [ligne],
        "/api/courses/chiffres": chiffres,
      }),
    });
    expect(r).toMatchObject({ etat: "ok", aVenir: [], chiffres: { chevauxActifs: 3, dotationsAnnee: null } });
  });

  it("chiffres absents ou douteux : pas de chiffres, les courses restent", async () => {
    const r = await lireAccueil({
      fetch: routeur({
        "/api/courses/upcoming": [],
        "/api/courses/recent-results": [ligne],
        "/api/courses/chiffres": { ...chiffres, chevauxActifs: -1 },
      }),
    });
    expect(r).toMatchObject({ etat: "ok", chiffres: null });
  });

  it("courses illisibles : indisponible", async () => {
    const r = await lireAccueil({
      fetch: routeur({ "/api/courses/upcoming": [], "/api/courses/chiffres": chiffres }),
    });
    expect(r).toEqual({ etat: "indisponible" });
  });

  it("valide la forme des chiffres", () => {
    expect(versChiffres(chiffres)).not.toBeNull();
    expect(versChiffres({ ...chiffres, jourTunis: "demain" })).toBeNull();
    expect(versChiffres({ ...chiffres, dotationsAnnee: "4.8M" })).toBeNull();
  });
});
