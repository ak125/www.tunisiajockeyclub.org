import { describe, expect, it } from "vitest";
import { ecrireApiPrivee, lireApiPrivee } from "./api.server";

const requete = new Request("https://site.test/admin", { headers: { cookie: "tjc.sid=abc" } });
const repondre = (status: number, corps: unknown = {}) =>
  (async () => new Response(JSON.stringify(corps), { status })) as unknown as typeof fetch;

async function statut(p: Promise<unknown>): Promise<number | string> {
  try {
    await p;
    return "ok";
  } catch (e) {
    return e instanceof Response ? e.status : "autre";
  }
}

describe("lecture d'une route privée", () => {
  it("transmet le cookie du visiteur et renvoie les données", async () => {
    let cookie: string | null = null;
    const f = (async (_u: URL, init: RequestInit) => {
      cookie = new Headers(init.headers).get("cookie");
      return new Response(JSON.stringify({ n: 1 }), { status: 200 });
    }) as unknown as typeof fetch;
    expect(await lireApiPrivee(requete, "/api/x", { fetch: f })).toEqual({ n: 1 });
    expect(cookie).toBe("tjc.sid=abc");
  });

  it("401 : renvoi vers la connexion avec retour à la page", async () => {
    try {
      await lireApiPrivee(requete, "/api/x", { fetch: repondre(401) });
      throw new Error("aurait dû rediriger");
    } catch (e) {
      expect(e).toBeInstanceOf(Response);
      expect((e as Response).status).toBe(302);
      expect((e as Response).headers.get("Location")).toBe("/login?redirectTo=%2Fadmin");
    }
  });

  it("403 refusé, panne et réponse illisible en 503", async () => {
    expect(await statut(lireApiPrivee(requete, "/api/x", { fetch: repondre(403) }))).toBe(403);
    expect(await statut(lireApiPrivee(requete, "/api/x", { fetch: repondre(404) }))).toBe(404);
    expect(await statut(lireApiPrivee(requete, "/api/x", { fetch: repondre(500) }))).toBe(503);
    const enPanne = (async () => {
      throw new TypeError("fetch failed");
    }) as unknown as typeof fetch;
    expect(await statut(lireApiPrivee(requete, "/api/x", { fetch: enPanne }))).toBe(503);
    const illisible = (async () => new Response("<html>", { status: 200 })) as unknown as typeof fetch;
    expect(await statut(lireApiPrivee(requete, "/api/x", { fetch: illisible }))).toBe(503);
  });
});

describe("écriture dans une route privée", () => {
  it("envoie le corps en JSON avec le cookie et renvoie les données", async () => {
    let recu: { methode?: string; corps?: string; cookie?: string | null } = {};
    const f = (async (_u: URL, init: RequestInit) => {
      recu = { methode: init.method, corps: String(init.body), cookie: new Headers(init.headers).get("cookie") };
      return new Response(JSON.stringify({ id: "c1" }), { status: 201 });
    }) as unknown as typeof fetch;
    expect(await ecrireApiPrivee(requete, "POST", "/api/x", { a: 1 }, { fetch: f })).toEqual({ ok: true, donnees: { id: "c1" } });
    expect(recu).toEqual({ methode: "POST", corps: '{"a":1}', cookie: "tjc.sid=abc" });
  });

  it("refus métier : messages renvoyés pour le formulaire", async () => {
    expect(
      await ecrireApiPrivee(requete, "PUT", "/api/x", {}, { fetch: repondre(400, { erreurs: ["Aucun cheval classé premier."] }) }),
    ).toEqual({ ok: false, statut: 400, erreurs: ["Aucun cheval classé premier."] });
    expect(
      await ecrireApiPrivee(requete, "PUT", "/api/x", {}, {
        fetch: repondre(400, { errors: [{ field: "partants.2.poidsKg", message: "Poids (kg) : 40 au minimum." }] }),
      }),
    ).toEqual({ ok: false, statut: 400, erreurs: ["Ligne 3 : Poids (kg) : 40 au minimum."] });
    expect(await ecrireApiPrivee(requete, "POST", "/api/x", {}, { fetch: repondre(409, { message: "Doublon" }) })).toEqual({
      ok: false,
      statut: 409,
      erreurs: ["Doublon"],
    });
  });

  it("403 refusé, panne en 503", async () => {
    expect(await statut(ecrireApiPrivee(requete, "POST", "/api/x", {}, { fetch: repondre(403) }))).toBe(403);
    expect(await statut(ecrireApiPrivee(requete, "POST", "/api/x", {}, { fetch: repondre(500) }))).toBe(503);
  });
});
