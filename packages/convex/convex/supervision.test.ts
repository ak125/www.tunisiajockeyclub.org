import { describe, expect, test } from "vitest";
import { api } from "./_generated/api";
import { reunionFictive } from "./test.setup";

describe("supervision", () => {
  test("signale une course passée sans arrivée ; réservée aux administrateurs", async () => {
    const { en } = await reunionFictive();
    // La réunion fictive est le 2026-12-20.
    const avant = await en("administrateur").query(api.supervision.etat, { aujourdhui: "2026-12-19" });
    expect(avant).toMatchObject({ statut: "ok", prochaineReunion: "2026-12-20", arriveesEnRetard: 0 });
    const apres = await en("administrateur").query(api.supervision.etat, { aujourdhui: "2026-12-21" });
    expect(apres).toMatchObject({ statut: "attention", derniereReunion: "2026-12-20", arriveesEnRetard: 1 });
    await expect(en("operateur").query(api.supervision.etat, { aujourdhui: "2026-12-21" })).rejects.toThrow(/INTERDIT/);
  });
});
