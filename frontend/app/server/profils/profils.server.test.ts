import { Effect } from "effect";
import { describe, expect, it, vi } from "vitest";
import { type DependancesLecture } from "~/server/lecture/lecture-api.server";
import { depuisApi, lireProfil, lireProfilPourPage } from "./profils.server";

const ID = "00000000-0000-4000-8005-000000000001";
const cheval = { id: ID, name: "TEST Alpha", birth_date: "2020-03-01", sex: "M", color: "", father: "", mother: "" };
const jockey = { id: ID, full_name: "TEST Jockey Un", license_number: "TST-1", jockey_inscriptions: [] };

const reponse = (corps: unknown, status = 200) =>
  new Response(typeof corps === "string" ? corps : JSON.stringify(corps), { status });

function deps(fetch: (url: string) => Promise<Response>): DependancesLecture & { appels: string[] } {
  const appels: string[] = [];
  return {
    appels,
    fetch: vi.fn(async (url: string | URL | Request) => {
      appels.push(String(url));
      return fetch(String(url));
    }) as unknown as typeof globalThis.fetch,
    apiUrl: "http://api.test",
    delaiMs: 200,
    reprises: 2,
    premiereAttenteMs: 1,
  };
}

describe("forme d'une fiche publique", () => {
  it("accepte une fiche complète, listes absentes comprises", () => {
    expect(depuisApi("chevaux", cheval)).toEqual(cheval);
    expect(depuisApi("jockeys", jockey)).toEqual(jockey);
    expect(depuisApi("entraineurs", { id: ID, full_name: "TEST Entraîneur" })).not.toBeNull();
  });
  it("refuse une fiche sans identifiant, sans nom ou avec une liste mal formée", () => {
    expect(depuisApi("chevaux", { ...cheval, id: "" })).toBeNull();
    expect(depuisApi("jockeys", { id: ID, name: "nom au mauvais champ" })).toBeNull();
    expect(depuisApi("entraineurs", { id: ID, full_name: "X", trained_horses: "aucun" })).toBeNull();
    expect(depuisApi("chevaux", [cheval])).toBeNull();
  });
});

describe("lecture d'une fiche publique", () => {
  it("succès : lit la bonne adresse de l'API", async () => {
    const d = deps(async () => reponse(cheval));
    await expect(lireProfilPourPage("chevaux", ID, d)).resolves.toEqual({ etat: "ok", valeur: cheval });
    expect(d.appels).toEqual([`http://api.test/api/profils/chevaux/${ID}`]);
  });
  it("absence : 404 donne « introuvable » sans nouvel essai", async () => {
    const d = deps(async () => reponse({}, 404));
    await expect(lireProfilPourPage("jockeys", ID, d)).resolves.toEqual({ etat: "introuvable" });
    expect(d.appels).toHaveLength(1);
  });
  it("identifiant invalide ou absent : refusé avant tout appel réseau", async () => {
    const d = deps(async () => reponse(jockey));
    await expect(lireProfilPourPage("jockeys", "../admin", d)).resolves.toEqual({ etat: "introuvable" });
    await expect(lireProfilPourPage("jockeys", undefined, d)).resolves.toEqual({ etat: "introuvable" });
    expect(d.appels).toHaveLength(0);
  });
  it("panne : 500 répété donne « indisponible » après 1 essai + 2 reprises", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const d = deps(async () => reponse({}, 500));
    await expect(lireProfilPourPage("entraineurs", ID, d)).resolves.toEqual({
      etat: "indisponible",
      cause: "SourceIndisponible",
    });
    expect(d.appels).toHaveLength(3);
  });
  it("récupération : une panne passagère puis un succès", async () => {
    let n = 0;
    const d = deps(async () => (++n === 1 ? reponse({}, 502) : reponse(jockey)));
    await expect(lireProfilPourPage("jockeys", ID, d)).resolves.toEqual({ etat: "ok", valeur: jockey });
    expect(n).toBe(2);
  });
  it("réponse incohérente : signalée, sans nouvel essai ni fiche affichée", async () => {
    const d = deps(async () => reponse({ id: ID }));
    const r = await Effect.runPromise(Effect.result(lireProfil("chevaux", ID, d)));
    expect(r._tag === "Failure" && r.failure._tag).toBe("ReponseIncoherente");
    expect(d.appels).toHaveLength(1);
  });
  it("délai dépassé : la requête est abandonnée puis reprise", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const d = deps(() => new Promise<Response>(() => {}));
    await expect(lireProfilPourPage("chevaux", ID, { ...d, delaiMs: 20 })).resolves.toEqual({
      etat: "indisponible",
      cause: "DelaiDepasse",
    });
    expect(d.appels).toHaveLength(3);
  });
});
