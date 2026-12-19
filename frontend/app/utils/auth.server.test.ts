import { afterEach, describe, expect, it, vi } from "vitest";
import { PAGE_MOT_DE_PASSE, requireAuth } from "./auth.server";

const utilisateur = (doitChangerMotDePasse: boolean) => ({
  id: "u1",
  email: "membre@example.invalid",
  firstName: null,
  lastName: null,
  role: "admin",
  doitChangerMotDePasse,
});

function backendRepond(user: unknown) {
  vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ user }), { status: 200 })));
}

const requete = (chemin: string) => new Request(`https://site.test${chemin}`, { headers: { cookie: "tjc.sid=x" } });

async function redirection(p: Promise<unknown>) {
  try {
    await p;
  } catch (e) {
    if (e instanceof Response) return { statut: e.status, vers: e.headers.get("location") };
    throw e;
  }
  return null;
}

afterEach(() => vi.unstubAllGlobals());

describe("mot de passe provisoire", () => {
  it("toute page privée renvoie vers le changement de mot de passe, même en administrateur", async () => {
    backendRepond(utilisateur(true));
    expect(await redirection(requireAuth(requete("/admin/comptes"), ["admin"]))).toEqual({
      statut: 302,
      vers: PAGE_MOT_DE_PASSE,
    });
  });

  it("la page de changement elle-même reste ouverte", async () => {
    backendRepond(utilisateur(true));
    await expect(requireAuth(requete(PAGE_MOT_DE_PASSE))).resolves.toMatchObject({ doitChangerMotDePasse: true });
  });

  it("mot de passe définitif : accès normal", async () => {
    backendRepond(utilisateur(false));
    await expect(requireAuth(requete("/admin/comptes"), ["admin"])).resolves.toMatchObject({ id: "u1" });
  });
});
