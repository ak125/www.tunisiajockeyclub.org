import { describe, expect, test } from "vitest";
import { api } from "./_generated/api";
import { reunionFictive } from "./test.setup";

async function chevalAvecRating() {
  const ctx = await reunionFictive(1);
  const chevalId = ctx.chevaux[0]!;
  const r1 = await ctx.op.mutation(api.ratings.proposer, {
    chevalId, valeurCentiemes: 7250, dateEffet: "2026-11-01", calcule: false,
  });
  await ctx.en("administrateur").mutation(api.ratings.approuver, { ratingId: r1 });
  return { ...ctx, chevalId, r1 };
}

describe("ratings", () => {
  test("approuver remplace l'ancien rating et met à jour la fiche, ensemble", async () => {
    const { op, en, t, chevalId, r1 } = await chevalAvecRating();
    const r2 = await op.mutation(api.ratings.proposer, {
      chevalId, valeurCentiemes: 7425, dateEffet: "2026-12-20", calcule: true,
    });
    await en("administrateur").mutation(api.ratings.approuver, { ratingId: r2 });
    const fiche = await t.query(api.chevaux.fiche, { chevalId });
    expect(fiche?.cheval.ratingCourantId).toBe(r2);
    expect(fiche?.rating?.valeurCentiemes).toBe(7425);
    const ancien = await t.run((c) => c.db.get(r1));
    expect(ancien?.statut).toBe("remplace");
    const approuves = (await t.query(api.ratings.historique, { chevalId })).filter((r) => r.statut === "approuve");
    expect(approuves).toHaveLength(1);
  });

  test("une deuxième approbation (réponse perdue) ne change rien", async () => {
    const { en, t, chevalId, r1 } = await chevalAvecRating();
    const res = await en("administrateur").mutation(api.ratings.approuver, { ratingId: r1 });
    expect(res).toEqual({ dejaApprouve: true });
    const hist = await t.query(api.ratings.historique, { chevalId });
    expect(hist.map((r) => r.statut)).toEqual(["approuve"]);
  });

  test("un échec en cours d'approbation n'écrit rien", async () => {
    const { op, en, t, chevalId, r1 } = await chevalAvecRating();
    // Rating daté avant le rating courant : refusé après lecture du précédent.
    const vieux = await op.mutation(api.ratings.proposer, {
      chevalId, valeurCentiemes: 6000, dateEffet: "2026-01-01", calcule: false,
    });
    await expect(en("administrateur").mutation(api.ratings.approuver, { ratingId: vieux })).rejects.toThrow(
      /RATING_PLUS_ANCIEN/,
    );
    const courant = await t.run((c) => c.db.get(r1));
    expect(courant?.statut).toBe("approuve");
    const cheval = await t.run((c) => c.db.get(chevalId));
    expect(cheval?.ratingCourantId).toBe(r1);
  });

  test("deux approbations successives laissent un seul rating courant", async () => {
    const { op, en, t, chevalId } = await chevalAvecRating();
    const a = await op.mutation(api.ratings.proposer, { chevalId, valeurCentiemes: 7300, dateEffet: "2026-12-01", calcule: true });
    const b = await op.mutation(api.ratings.proposer, { chevalId, valeurCentiemes: 7350, dateEffet: "2026-12-02", calcule: true });
    const admin = en("administrateur");
    await Promise.all([
      admin.mutation(api.ratings.approuver, { ratingId: a }),
      admin.mutation(api.ratings.approuver, { ratingId: b }),
    ]);
    const hist = await t.query(api.ratings.historique, { chevalId });
    expect(hist.filter((r) => r.statut === "approuve")).toHaveLength(1);
    const cheval = await t.run((c) => c.db.get(chevalId));
    expect(cheval?.ratingCourantId).toBe(b);
  });

  test("seul l'administrateur approuve", async () => {
    const { op, chevalId } = await chevalAvecRating();
    const r = await op.mutation(api.ratings.proposer, { chevalId, valeurCentiemes: 7000, dateEffet: "2026-12-30", calcule: false });
    await expect(op.mutation(api.ratings.approuver, { ratingId: r })).rejects.toThrow(/INTERDIT/);
  });

  test("refuse une valeur décimale (centièmes entiers)", async () => {
    const { op, chevalId } = await chevalAvecRating();
    await expect(
      op.mutation(api.ratings.proposer, { chevalId, valeurCentiemes: 72.5, dateEffet: "2026-12-30", calcule: false }),
    ).rejects.toThrow(/ENTIER_INVALIDE/);
  });
});
