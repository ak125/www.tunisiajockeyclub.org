import { describe, expect, it } from "vitest";
import { convexFactice, panne } from "~/server/lecture/convex-factice";
import { lireProfilPourPage } from "./profils.server";

describe("fiches publiques", () => {
  it("jockey et entraîneur : même requête, rôle transmis", async () => {
    const { d, appels } = convexFactice({ "publiques:licencie": { id: "l1", nom: "TEST" } });
    expect(await lireProfilPourPage("jockeys", "l1", d)).toMatchObject({ etat: "ok" });
    await lireProfilPourPage("entraineurs", "l1", d);
    expect(appels.map((a) => a.args)).toEqual([
      { ref: "l1", role: "jockey" },
      { ref: "l1", role: "entraineur" },
    ]);
  });

  it("adresse mal formée : introuvable sans appel", async () => {
    const { d, appels } = convexFactice({});
    expect(await lireProfilPourPage("chevaux", "../admin", d)).toEqual({ etat: "introuvable" });
    expect(await lireProfilPourPage("chevaux", undefined, d)).toEqual({ etat: "introuvable" });
    expect(appels).toHaveLength(0);
  });

  it("inconnu : introuvable ; panne : indisponible", async () => {
    expect(await lireProfilPourPage("chevaux", "c1", convexFactice({ "publiques:cheval": null }).d)).toEqual({
      etat: "introuvable",
    });
    expect(await lireProfilPourPage("chevaux", "c1", convexFactice({ "publiques:cheval": panne }).d)).toMatchObject({
      etat: "indisponible",
    });
  });
});
