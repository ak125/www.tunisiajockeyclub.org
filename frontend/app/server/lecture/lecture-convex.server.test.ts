import { api } from "@fafa/convex/convex/_generated/api";
import { describe, expect, it } from "vitest";
import { convexFactice, erreurMetier, panne } from "./convex-factice";
import { aujourdhuiATunis, lireConvexPourPage } from "./lecture-convex.server";

describe("lecture Convex des pages publiques", () => {
  it("valeur : ok ; null : introuvable", async () => {
    const { d } = convexFactice({ "publiques:cheval": { id: "c1" } });
    expect(await lireConvexPourPage(api.publiques.cheval, { ref: "c1" }, "test", d)).toEqual({
      etat: "ok",
      valeur: { id: "c1" },
    });
    const vide = convexFactice({ "publiques:cheval": null });
    expect(await lireConvexPourPage(api.publiques.cheval, { ref: "c1" }, "test", vide.d)).toEqual({ etat: "introuvable" });
  });

  it("panne : deux reprises, puis indisponible", async () => {
    const { d, appels } = convexFactice({ "publiques:cheval": panne });
    expect(await lireConvexPourPage(api.publiques.cheval, { ref: "c1" }, "test", d)).toEqual({
      etat: "indisponible",
      cause: "SourceIndisponible",
    });
    expect(appels).toHaveLength(3);
  });

  it("erreur métier : pas de reprise ; date invalide = introuvable", async () => {
    const { d, appels } = convexFactice({ "publiques:accueil": erreurMetier("DATE_INVALIDE") });
    expect(await lireConvexPourPage(api.publiques.accueil, { aujourdhui: "x" }, "test", d)).toEqual({
      etat: "introuvable",
    });
    expect(appels).toHaveLength(1);
    const autre = convexFactice({ "publiques:accueil": erreurMetier("AUTRE") });
    expect(await lireConvexPourPage(api.publiques.accueil, { aujourdhui: "x" }, "test", autre.d)).toMatchObject({
      etat: "indisponible",
      cause: "ReponseIncoherente",
    });
  });

  it("délai dépassé : indisponible", async () => {
    const { d } = convexFactice({ "publiques:cheval": () => new Promise(() => {}) }, { delaiMs: 10, reprises: 0 });
    expect(await lireConvexPourPage(api.publiques.cheval, { ref: "c1" }, "test", d)).toEqual({
      etat: "indisponible",
      cause: "DelaiDepasse",
    });
  });

  it("le jour est celui de Tunis", () => {
    expect(aujourdhuiATunis(new Date("2026-12-31T23:30:00Z"))).toBe("2027-01-01");
  });
});
