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
    const approuves = (await op.query(api.ratings.historique, { chevalId })).filter((r) => r.statut === "approuve");
    expect(approuves).toHaveLength(1);
  });

  test("une deuxième approbation (réponse perdue) ne change rien", async () => {
    const { op, en, t, chevalId, r1 } = await chevalAvecRating();
    const res = await en("administrateur").mutation(api.ratings.approuver, { ratingId: r1 });
    expect(res).toEqual({ dejaApprouve: true });
    const hist = await op.query(api.ratings.historique, { chevalId });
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
    const hist = await op.query(api.ratings.historique, { chevalId });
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

type Arrivee = { cheval: number; place?: number; ecart?: string; poidsKg: number; statut?: "couru" | "non_classe" | "disqualifie" }[];

/** Une course de 1 600 m (1 kg par longueur) courue et officialisée, avec ses partants. */
async function course(ctx: Awaited<ReturnType<typeof reunionFictive>>, date: string, arrivee: Arrivee) {
  const { op, hippodromeId, chevaux } = ctx;
  const reunionId = await op.mutation(api.courses.creerReunion, { hippodromeId, date });
  const courseId = await op.mutation(api.courses.creerCourse, { reunionId, numero: 1, nom: `TEST ${date}`, distanceM: 1600 });
  const lignes = [];
  for (const a of arrivee) {
    const partantId = await op.mutation(api.courses.ajouterPartant, { courseId, chevalId: chevaux[a.cheval]!, poidsG: a.poidsKg * 1000 });
    lignes.push({ partantId, statut: a.statut ?? ("couru" as const), placeArrivee: a.place, ecartTexte: a.ecart });
  }
  await op.mutation(api.courses.enregistrerArrivee, { courseId, lignes });
  await op.mutation(api.courses.officialiser, { courseId });
  return { courseId, lignes };
}

const ARRIVEE: Arrivee = [
  { cheval: 0, place: 1, poidsKg: 58 },
  { cheval: 1, place: 2, ecart: "2 L", poidsKg: 56 },
  { cheval: 2, statut: "non_classe", poidsKg: 55 },
];

describe("valeur handicap calculée à l'officialisation (barème France Galop)", () => {
  async function troisCourses() {
    const ctx = await reunionFictive(3);
    await course(ctx, "2026-12-01", ARRIVEE);
    await course(ctx, "2026-12-08", ARRIVEE);
    return { ...ctx, derniere: await course(ctx, "2026-12-15", ARRIVEE) };
  }

  test("rien avant 3 courses, puis publiée aussitôt ; rien pour le non classé", async () => {
    const ctx = await reunionFictive(3);
    await course(ctx, "2026-12-01", ARRIVEE);
    await course(ctx, "2026-12-08", ARRIVEE);
    expect((await ctx.t.query(api.chevaux.fiche, { chevalId: ctx.chevaux[0]! }))?.rating).toBeNull();
    await course(ctx, "2026-12-15", ARRIVEE);
    const [a, b, c] = await Promise.all(ctx.chevaux.map((chevalId) => ctx.t.query(api.chevaux.fiche, { chevalId })));
    // Sans cheval de référence : gagnant 58 kg ; 2e à 2 L à 1 600 m : 56 − 2 = 54 kg.
    expect(a?.rating).toMatchObject({ valeurCentiemes: 5800, statut: "approuve", dateEffet: "2026-12-15" });
    expect(b?.rating?.valeurCentiemes).toBe(5400);
    expect(c?.rating).toBeNull();
    const h = await ctx.op.query(api.ratings.historique, { chevalId: ctx.chevaux[0]! });
    expect(h[0]?.entrees).toMatchObject({ bareme: "kg-france-galop-2026-v1" });
  });

  test("le niveau d'une course vient des chevaux déjà classés", async () => {
    const ctx = await troisCourses();
    // Le 3e cheval, sans valeur, bat le cheval 0 (58 kg) d'une longueur à poids égal.
    await course(ctx, "2026-12-22", [
      { cheval: 2, place: 1, poidsKg: 58 },
      { cheval: 0, place: 2, ecart: "1 L", poidsKg: 58 },
      { cheval: 1, place: 3, ecart: "1 L", poidsKg: 56 },
    ]);
    const partants = await ctx.t.run((c) => c.db.query("partants").collect());
    const derniere = partants.filter((p) => p.ecartTexte === "1 L" || p.poidsG === 58_000).slice(-3);
    // Bruts : c 58, a 57, b 54 ; références a (58 − 57 = 1) et b (54 − 54 = 0) → niveau 0,5.
    expect(derniere.map((p) => p.valeurCourseCentiemes)).toEqual([5850, 5750, 5450]);
  });

  test("une correction recalcule la course, un seul rating reste courant", async () => {
    const ctx = await troisCourses();
    const { courseId, lignes } = ctx.derniere;
    await ctx.en("administrateur").mutation(api.courses.corrigerResultat, {
      courseId,
      motif: "TEST réclamation",
      lignes: [
        { ...lignes[0]!, placeArrivee: 2, ecartTexte: "2 L" },
        { ...lignes[1]!, placeArrivee: 1, ecartTexte: undefined },
        lignes[2]!,
      ],
    });
    // Cheval 0 : 58, 58, 56 → (58 + 58) / 2 = 58 ; cheval 1 : 54, 54, 56 → 55.
    const a = await ctx.t.query(api.chevaux.fiche, { chevalId: ctx.chevaux[0]! });
    const b = await ctx.t.query(api.chevaux.fiche, { chevalId: ctx.chevaux[1]! });
    expect(a?.rating?.valeurCentiemes).toBe(5800);
    expect(b?.rating?.valeurCentiemes).toBe(5500);
    const h = await ctx.op.query(api.ratings.historique, { chevalId: ctx.chevaux[1]! });
    expect(h.filter((r) => r.statut === "approuve")).toHaveLength(1);
  });

  test("un cheval disqualifié qui n'a plus 3 valeurs course perd sa valeur", async () => {
    const ctx = await troisCourses();
    const { courseId, lignes } = ctx.derniere;
    await ctx.en("administrateur").mutation(api.courses.corrigerResultat, {
      courseId,
      motif: "TEST disqualification",
      lignes: [{ ...lignes[0]!, statut: "disqualifie", motif: "gêne" }, { ...lignes[1]!, placeArrivee: 1, ecartTexte: undefined }, lignes[2]!],
    });
    expect((await ctx.t.query(api.chevaux.fiche, { chevalId: ctx.chevaux[0]! }))?.rating).toBeNull();
    const h = await ctx.op.query(api.ratings.historique, { chevalId: ctx.chevaux[0]! });
    expect(h.map((r) => r.statut)).toEqual(["remplace"]);
  });

  test("un écart illisible est refusé à la saisie", async () => {
    const ctx = await reunionFictive(2);
    await expect(
      ctx.op.mutation(api.courses.enregistrerArrivee, {
        courseId: ctx.courseId,
        lignes: [
          { partantId: ctx.partants[0]!, statut: "couru", placeArrivee: 1 },
          { partantId: ctx.partants[1]!, statut: "couru", placeArrivee: 2, ecartTexte: "un peu" },
        ],
      }),
    ).rejects.toThrow(/ECART_ILLISIBLE/);
  });

  test("l'historique (avec les calculs non publiés) n'est pas public", async () => {
    const ctx = await troisCourses();
    await expect(ctx.t.query(api.ratings.historique, { chevalId: ctx.chevaux[0]! })).rejects.toThrow();
  });
});
