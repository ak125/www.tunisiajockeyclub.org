import { Effect } from "effect";
import { describe, expect, it, vi } from "vitest";
import { depuisApi, lireFiche, lireFichePourPage, type Dependances } from "./fiche-course.server";

const courseApi = {
  id: "00000000-0000-4000-8006-000000000001",
  name: "TEST Prix Un",
  date: "2026-12-20T14:30:00.000Z",
  status: "completed",
  distance: 1600,
  distanceMeters: 1600,
  maxRunners: 10,
  prizeMoney: 5000,
  racecourse: { name: "TEST Hippodrome", location: "Tunis" },
  raceNumber: 1,
  raceType: "plat",
  category: "Pur Sang Arabe",
  conditions: null,
  raceEntries: [{ id: "e1" }, { id: "e2" }],
  raceResults: [
    { position: 2, horse: { id: "h2", name: "TEST Deux" }, jockey: null, time: null, lengthsBehind: 1.5 },
    { position: 1, horse: { id: "h1", name: "TEST Un" }, jockey: { id: "j1", name: "TEST Jockey" }, time: "1:38.4", lengthsBehind: null },
  ],
};

const json = (corps: unknown, status = 200) =>
  new Response(JSON.stringify(corps), { status, headers: { "content-type": "application/json" } });

function deps(fetchImpl: (url: string, init?: RequestInit) => Promise<Response>, autres: Partial<Dependances> = {}): Dependances {
  return {
    fetch: vi.fn(fetchImpl) as unknown as typeof fetch,
    apiUrl: "http://api.test",
    lireConvex: null,
    delaiMs: 50,
    reprises: 2,
    premiereAttenteMs: 1,
    ...autres,
  };
}

const executer = (ref: string, d: Dependances) => Effect.runPromise(Effect.result(lireFiche(ref, d)));

describe("lecture de la fiche d'une course", () => {
  it("succès : convertit la réponse de l'API, résultats triés, sans rien inventer", async () => {
    const d = deps(async () => json(courseApi));
    const issue = await lireFichePourPage(courseApi.id, d);
    expect(issue.etat).toBe("ok");
    if (issue.etat !== "ok") return;
    expect(issue.fiche.course.status).toBe("finished");
    expect(issue.fiche.course.participantCount).toBe(2);
    expect(issue.fiche.results).toEqual([
      { position: 1, horseName: "TEST Un", jockeyName: "TEST Jockey", time: "1:38.4", gap: "Gagnant", disqualifie: false },
      { position: 2, horseName: "TEST Deux", jockeyName: "Non spécifié", time: null, gap: "1.5L", disqualifie: false },
    ]);
    expect(d.fetch).toHaveBeenCalledTimes(1);
  });

  it("ex æquo et disqualifié : gagnants ex æquo, disqualifié affiché en dernier", () => {
    const cheval = (id: string) => ({ id, name: `TEST ${id}` });
    const fiche = depuisApi({
      ...courseApi,
      raceResults: [
        { position: 1, horse: cheval("D"), jockey: null, time: null, lengthsBehind: null, disqualified: true },
        { position: 3, horse: cheval("C"), jockey: null, time: null, lengthsBehind: 2 },
        { position: 1, horse: cheval("A"), jockey: null, time: null, lengthsBehind: null },
        { position: 1, horse: cheval("B"), jockey: null, time: null, lengthsBehind: null },
      ],
    });
    expect(fiche?.results.map((r) => [r.horseName, r.position, r.gap, r.disqualifie])).toEqual([
      ["TEST A", 1, "Gagnant ex æquo", false],
      ["TEST B", 1, "Gagnant ex æquo", false],
      ["TEST C", 3, "2L", false],
      ["TEST D", 1, "Disqualifié", true],
    ]);
  });

  it("course terminée sans résultat publié : liste vide, pas de faux classement", () => {
    const fiche = depuisApi({ ...courseApi, raceResults: [] });
    expect(fiche?.results).toEqual([]);
    expect(fiche?.course.status).toBe("finished");
  });

  it("absence : 404 donne « introuvable » sans nouvel essai", async () => {
    const d = deps(async () => json({ message: "Course non trouvée" }, 404));
    expect(await lireFichePourPage("inconnue", d)).toEqual({ etat: "introuvable" });
    expect(d.fetch).toHaveBeenCalledTimes(1);
  });

  it("identifiant invalide : refusé avant tout appel réseau", async () => {
    const d = deps(async () => json(courseApi));
    expect(await lireFichePourPage("../../admin", d)).toEqual({ etat: "introuvable" });
    expect(d.fetch).not.toHaveBeenCalled();
  });

  it("panne : 500 répété donne « indisponible » après 1 essai + 2 reprises", async () => {
    const d = deps(async () => json({ message: "boom" }, 500));
    const r = await executer(courseApi.id, d);
    expect(r._tag === "Failure" && r.failure._tag).toBe("SourceIndisponible");
    expect(d.fetch).toHaveBeenCalledTimes(3);
    expect(await lireFichePourPage(courseApi.id, deps(async () => json({}, 500)))).toEqual({
      etat: "indisponible",
      cause: "SourceIndisponible",
    });
  });

  it("délai dépassé : la requête est annulée puis reprise", async () => {
    const annulations: boolean[] = [];
    const d = deps(
      (_url, init) =>
        new Promise<Response>((_res, rej) => {
          init?.signal?.addEventListener("abort", () => {
            annulations.push(true);
            rej(new Error("aborted"));
          });
        }),
      { reprises: 1 },
    );
    const r = await executer(courseApi.id, d);
    expect(r._tag === "Failure" && r.failure._tag).toBe("DelaiDepasse");
    expect(annulations).toHaveLength(2);
  });

  it("récupération : une panne passagère puis un succès", async () => {
    let appels = 0;
    const d = deps(async () => (++appels === 1 ? Promise.reject(new Error("ECONNREFUSED")) : json(courseApi)));
    const issue = await lireFichePourPage(courseApi.id, d);
    expect(issue.etat).toBe("ok");
    expect(appels).toBe(2);
  });

  it("réponse incohérente : pas de reprise, signalée comme indisponible", async () => {
    const d = deps(async () => json({ id: 1 }));
    expect(await lireFichePourPage(courseApi.id, d)).toEqual({ etat: "indisponible", cause: "ReponseIncoherente" });
    expect(d.fetch).toHaveBeenCalledTimes(1);
  });

  it("pilote Convex : course inconnue ou Convex en panne, l'API prend le relais", async () => {
    const inconnue = deps(async () => json(courseApi), { lireConvex: async () => null });
    expect((await lireFichePourPage(courseApi.id, inconnue)).etat).toBe("ok");
    const panne = deps(async () => json(courseApi), {
      lireConvex: async () => {
        throw new Error("convex down");
      },
    });
    const issue = await lireFichePourPage(courseApi.id, panne);
    expect(issue.etat === "ok" && issue.fiche.source).toBe("api");
  });
});
