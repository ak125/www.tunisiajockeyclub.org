import { RouterContextProvider } from "react-router";
import { describe, expect, it } from "vitest";
import { sessionContexte, type Moi, type SessionConvex } from "~/server/convex/session.server";
import { codeErreur, destinationSure, getOptionalUser, PAGE_MOT_DE_PASSE, requireAuth, versUser } from "./auth.server";

const moi = (enPlus: Partial<Moi> = {}): Moi => ({
  nomAffiche: "TEST Admin",
  identifiant: "test-admin",
  role: "administrateur",
  actif: true,
  motDePasseProvisoire: false,
  ...enPlus,
});

/** Contexte de requête avec une fausse session Convex qui renvoie `compte`. */
function contexte(compte: Moi | null | Error) {
  const context = new RouterContextProvider();
  const session = {
    moi: async () => {
      if (compte instanceof Error) throw compte;
      return compte;
    },
  } as unknown as SessionConvex;
  context.set(sessionContexte, session);
  return context;
}

const requete = (chemin: string) => new Request(`https://site.test${chemin}`);

async function refus(p: Promise<unknown>) {
  try {
    await p;
  } catch (e) {
    if (e instanceof Response) return { statut: e.status, vers: e.headers.get("location") };
    throw e;
  }
  return null;
}

describe("compte Convex → utilisateur du site", () => {
  it("traduit les rôles, écarte un compte inactif", () => {
    expect(versUser(moi({ role: "operateur" }))).toMatchObject({ role: "operator", identifiant: "test-admin", name: "TEST Admin" });
    expect(versUser(moi({ actif: false }))).toBeNull();
    expect(versUser(null)).toBeNull();
  });

  it("Convex injoignable : visiteur non connecté, pas d'erreur", async () => {
    await expect(getOptionalUser({ context: contexte(new Error("panne")) })).resolves.toBeNull();
  });
});

describe("requireAuth", () => {
  it("sans session : vers la connexion, avec la page demandée", async () => {
    expect(await refus(requireAuth({ request: requete("/admin/comptes"), context: contexte(null) }))).toEqual({
      statut: 302,
      vers: "/login?redirectTo=%2Fadmin%2Fcomptes",
    });
  });

  it("mot de passe provisoire : toute page privée renvoie vers le changement, sauf elle-même", async () => {
    const context = contexte(moi({ motDePasseProvisoire: true }));
    expect(await refus(requireAuth({ request: requete("/admin/comptes"), context }, ["admin"]))).toEqual({
      statut: 302,
      vers: PAGE_MOT_DE_PASSE,
    });
    await expect(requireAuth({ request: requete(PAGE_MOT_DE_PASSE), context })).resolves.toMatchObject({
      doitChangerMotDePasse: true,
    });
  });

  it("rôle insuffisant : 403", async () => {
    const context = contexte(moi({ role: "membre" }));
    expect(await refus(requireAuth({ request: requete("/admin/courses"), context }, ["operator", "admin"]))).toEqual({
      statut: 403,
      vers: null,
    });
  });
});

describe("outils", () => {
  it("destination : chemin interne seulement", () => {
    expect(destinationSure("/admin")).toBe("/admin");
    expect(destinationSure("//exemple.test")).toBe("/dashboard");
    expect(destinationSure("https://exemple.test")).toBe("/dashboard");
    expect(destinationSure("/\\exemple.test")).toBe("/dashboard");
  });

  it("code d'une ConvexError", () => {
    expect(codeErreur({ data: { code: "INTERDIT" } })).toBe("INTERDIT");
    expect(codeErreur(new Error("x"))).toBeNull();
  });
});
