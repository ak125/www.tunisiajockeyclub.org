import { describe, expect, test } from "vitest";
import { api } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { preparer } from "./test.setup";

/** Base avec un hippodrome, trois chevaux et deux jockeys licenciés, saisis par l'opérateur. */
async function base() {
  const ctx = await preparer();
  const op = ctx.en("operateur");
  const hippodromeId = await op.mutation(api.referentiels.enregistrerHippodrome, {
    nom: "TEST Hippodrome",
    code: "tst",
    pistes: ["plat"],
  });
  const chevaux: Id<"chevaux">[] = [];
  for (const i of [1, 2, 3]) {
    chevaux.push(
      await op.mutation(api.referentiels.enregistrerCheval, { nom: `TEST Cheval ${i}`, immatriculation: `TEST-${i}`, actif: true }),
    );
  }
  const jockeys: Id<"personnes">[] = [];
  for (const i of [1, 2]) {
    const licenceId = await op.mutation(api.referentiels.enregistrerLicencie, {
      personne: { type: "personne", prenom: "TEST", nom: `Jockey ${i}` },
      licence: { type: "jockey", numero: `test-j-${i}`, statut: "active" },
    });
    jockeys.push((await op.query(api.referentiels.licencie, { id: licenceId }))!.personne!._id);
  }
  const courseId = await op.mutation(api.saisie.creerCourse, {
    hippodromeId,
    date: "2026-12-20",
    numero: 1,
    nom: "TEST Prix d'essai",
    heureDepart: "14:35",
    distanceM: 1600,
    partantsMax: 2,
  });
  return { ...ctx, op, hippodromeId, chevaux, jockeys, courseId };
}

describe("saisie des courses", () => {
  test("réservée aux opérateurs et administrateurs", async () => {
    const { en, t } = await base();
    await expect(en("membre").query(api.saisie.listeCourses, {})).rejects.toThrow(/INTERDIT/);
    await expect(t.query(api.saisie.choix, {})).rejects.toThrow(/NON_CONNECTE/);
  });

  test("créer une course crée la réunion du jour une seule fois", async () => {
    const { op, hippodromeId, t } = await base();
    await op.mutation(api.saisie.creerCourse, { hippodromeId, date: "2026-12-20", numero: 2, nom: "TEST 2", distanceM: 1200 });
    expect(await t.run((c) => c.db.query("reunions").collect())).toHaveLength(1);
    await expect(
      op.mutation(api.saisie.creerCourse, { hippodromeId, date: "2026-12-20", numero: 2, nom: "TEST bis", distanceM: 1200 }),
    ).rejects.toThrow(/NUMERO_DEJA_PRIS/);
    const liste = await op.query(api.saisie.listeCourses, {});
    expect(liste.map((l) => l.numero).sort()).toEqual([1, 2]);
  });

  test("modifier une course la déplace et efface les champs vidés", async () => {
    const { op, hippodromeId, courseId } = await base();
    await op.mutation(api.saisie.modifierCourse, { courseId, hippodromeId, date: "2026-12-21", numero: 1, nom: "TEST Renommée", distanceM: 2000 });
    const c = await op.query(api.saisie.course, { courseId });
    expect(c).toMatchObject({ nom: "TEST Renommée", date: "2026-12-21", distanceM: 2000, heureDepart: null, partantsMax: null });
  });

  test("partants : règles vérifiées avant toute écriture", async () => {
    const { op, courseId, chevaux, jockeys } = await base();
    const [c1, c2, c3] = chevaux as [Id<"chevaux">, Id<"chevaux">, Id<"chevaux">];
    const [j1, j2] = jockeys as [Id<"personnes">, Id<"personnes">];
    const enr = (partants: Parameters<typeof op.mutation<typeof api.saisie.enregistrerPartants>>[1]["partants"]) =>
      op.mutation(api.saisie.enregistrerPartants, { courseId, partants });
    await expect(enr([{ chevalId: c1, nonPartant: false }, { chevalId: c1, nonPartant: false }])).rejects.toThrow(/CHEVAL_DEJA_ENGAGE/);
    await expect(enr([{ chevalId: c1, dossard: 1, nonPartant: false }, { chevalId: c2, dossard: 1, nonPartant: false }])).rejects.toThrow(/DOSSARD_EN_DOUBLE/);
    await expect(enr([{ chevalId: c1, jockeyId: j1, nonPartant: false }, { chevalId: c2, jockeyId: j1, nonPartant: false }])).rejects.toThrow(/JOCKEY_DEJA_ENGAGE/);
    await expect(enr([{ chevalId: c1, nonPartant: true }])).rejects.toThrow(/MOTIF_NON_PARTANT_MANQUANT/);
    await expect(
      enr([{ chevalId: c1, nonPartant: false }, { chevalId: c2, nonPartant: false }, { chevalId: c3, nonPartant: false }]),
    ).rejects.toThrow(/COURSE_COMPLETE/);
    expect((await op.query(api.saisie.course, { courseId }))!.partants).toHaveLength(0);

    // Un non-partant ne compte pas dans le maximum.
    await enr([
      { chevalId: c1, dossard: 1, jockeyId: j1, poidsG: 57_500, nonPartant: false },
      { chevalId: c2, dossard: 2, jockeyId: j2, nonPartant: false },
      { chevalId: c3, dossard: 3, nonPartant: true, motif: "Boiterie" },
    ]);
    const c = await op.query(api.saisie.course, { courseId });
    expect(c!.partants.map((p) => [p.dossard, p.statut])).toEqual([[1, "declare"], [2, "declare"], [3, "non_partant"]]);

    // Remplacer la liste retire les chevaux absents.
    await enr([{ chevalId: c1, dossard: 1, nonPartant: false }]);
    expect((await op.query(api.saisie.course, { courseId }))!.partants).toHaveLength(1);
  });

  test("un cheval retiré ou un jockey sans licence active ne peut pas courir", async () => {
    const { op, courseId, chevaux, t } = await base();
    const c1 = chevaux[0]!;
    await op.mutation(api.referentiels.enregistrerCheval, { id: c1, nom: "TEST Cheval 1", immatriculation: "TEST-1", actif: false });
    await expect(op.mutation(api.saisie.enregistrerPartants, { courseId, partants: [{ chevalId: c1, nonPartant: false }] })).rejects.toThrow(/CHEVAL_RETIRE/);
    const sansLicence = await t.run((c) => c.db.insert("personnes", { type: "personne", nom: "TEST", nomAffiche: "TEST" }));
    await expect(
      op.mutation(api.saisie.enregistrerPartants, { courseId, partants: [{ chevalId: chevaux[1]!, jockeyId: sansLicence, nonPartant: false }] }),
    ).rejects.toThrow(/JOCKEY_SANS_LICENCE_ACTIVE/);
  });

  test("après l'arrivée, course et partants sont figés ; l'arrivée est tracée", async () => {
    const { op, courseId, chevaux, hippodromeId } = await base();
    await op.mutation(api.saisie.enregistrerPartants, {
      courseId,
      partants: chevaux.slice(0, 2).map((chevalId, i) => ({ chevalId, dossard: i + 1, nonPartant: false })),
    });
    const { partants } = (await op.query(api.saisie.course, { courseId }))!;
    await op.mutation(api.courses.enregistrerArrivee, {
      courseId,
      lignes: partants.map((p, i) => ({ partantId: p.partantId, statut: "couru" as const, placeArrivee: i + 1 })),
    });
    await expect(op.mutation(api.saisie.enregistrerPartants, { courseId, partants: [] })).rejects.toThrow(/ARRIVEE_DEJA_SAISIE/);
    await expect(
      op.mutation(api.saisie.modifierCourse, { courseId, hippodromeId, date: "2026-12-20", numero: 1, nom: "X", distanceM: 1600 }),
    ).rejects.toThrow(/ARRIVEE_DEJA_SAISIE/);
    const c = await op.query(api.saisie.course, { courseId });
    expect(c!.historique.map((h) => [h.type, h.auteur])).toEqual([["arrivee", "TEST test-operateur"]]);
    expect((await op.query(api.saisie.listeCourses, {}))[0]).toMatchObject({ arriveeSaisie: true, partants: 2 });
  });
});

describe("annulation, arrivée avec non-classé, fiche par adresse", () => {
  test("annuler puis rétablir une course programmée", async () => {
    const { op, courseId } = await base();
    await op.mutation(api.saisie.annulerCourse, { courseId });
    expect((await op.query(api.saisie.course, { courseId }))?.statut).toBe("annulee");
    await expect(
      op.mutation(api.saisie.enregistrerPartants, { courseId, partants: [] }),
    ).rejects.toThrow(/COURSE_VERROUILLEE/);
    await op.mutation(api.saisie.retablirCourse, { courseId });
    expect((await op.query(api.saisie.course, { courseId }))?.statut).toBe("programmee");
  });

  test("un partant non classé n'a pas de place ; le classement reste cohérent", async () => {
    const { op, courseId, chevaux } = await base();
    await op.mutation(api.saisie.enregistrerPartants, {
      courseId,
      partants: [
        { chevalId: chevaux[0]!, dossard: 1, nonPartant: false },
        { chevalId: chevaux[1]!, dossard: 2, nonPartant: false },
      ],
    });
    const f = (await op.query(api.saisie.course, { courseId }))!;
    const [a, b] = f.partants;
    await expect(
      op.mutation(api.courses.enregistrerArrivee, {
        courseId,
        lignes: [
          { partantId: a!.partantId, statut: "couru", placeArrivee: 1 },
          { partantId: b!.partantId, statut: "non_classe", placeArrivee: 2 },
        ],
      }),
    ).rejects.toThrow(/PLACE_INCOHERENTE/);
    await op.mutation(api.courses.enregistrerArrivee, {
      courseId,
      lignes: [
        { partantId: a!.partantId, statut: "couru", placeArrivee: 1 },
        { partantId: b!.partantId, statut: "non_classe", motif: "Tombé" },
      ],
    });
    const apres = (await op.query(api.saisie.course, { courseId }))!;
    expect(apres.statut).toBe("declaree");
    expect(apres.partants.map((p) => p.statut)).toEqual(["couru", "non_classe"]);
  });

  test("une adresse mal formée donne null", async () => {
    const { op } = await base();
    expect(await op.query(api.saisie.course, { courseId: "pas-un-id" })).toBeNull();
  });
});
