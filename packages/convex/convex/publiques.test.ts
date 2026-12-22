import { describe, expect, test } from "vitest";
import { api, internal } from "./_generated/api";
import { base, reunionFictive } from "./test.setup";

const PAGE = { numItems: 20, cursor: null };

/** Course fictive courue et officialisée : cheval 1 gagne avec le jockey TEST. */
async function courseOfficielle() {
  const ctx = await reunionFictive(3);
  const { t, op, courseId, chevaux, partants } = ctx;
  const jockey = await t.run(async (c) => {
    const personneId = await c.db.insert("personnes", { type: "personne", nom: "Jockey", nomAffiche: "TEST Jockey" });
    const licenceId = await c.db.insert("licences", { personneId, type: "jockey", numero: "TEST-J-1", statut: "active" });
    const entraineurId = await c.db.insert("personnes", { type: "personne", nom: "Entraîneur", nomAffiche: "TEST Entraîneur" });
    const licenceEntraineur = await c.db.insert("licences", {
      personneId: entraineurId,
      type: "entraineur",
      numero: "TEST-E-1",
      statut: "active",
    });
    await c.db.patch(partants[0]!, { jockeyId: personneId, entraineurId });
    await c.db.patch(chevaux[0]!, { entraineurId });
    return { personneId, licenceId, licenceEntraineur };
  });
  const lignes = [
    { partantId: partants[0]!, statut: "couru" as const, placeArrivee: 1 },
    { partantId: partants[1]!, statut: "couru" as const, placeArrivee: 2 },
    { partantId: partants[2]!, statut: "couru" as const, placeArrivee: 3 },
  ];
  await op.mutation(api.courses.enregistrerArrivee, { courseId, lignes });
  return { ...ctx, jockey, lignes };
}

describe("lectures publiques sans compte", () => {
  test("la liste ne montre le gagnant qu'après officialisation", async () => {
    const { t, op, courseId } = await courseOfficielle();
    let liste = await t.query(api.publiques.listeCourses, { filtre: "toutes", aujourdhui: "2026-12-22", paginationOpts: PAGE });
    expect(liste.page).toHaveLength(1);
    expect(liste.page[0]).toMatchObject({ statut: "declaree", gagnant: null, partants: 3, date: "2026-12-20" });

    await op.mutation(api.courses.officialiser, { courseId });
    liste = await t.query(api.publiques.listeCourses, { filtre: "terminees", aujourdhui: "2026-12-22", paginationOpts: PAGE });
    expect(liste.page[0]).toMatchObject({ statut: "officielle", gagnant: "TEST Cheval 1", hippodrome: "TEST Hippodrome" });
  });

  test("« à venir » : courses programmées à partir d'aujourd'hui, la plus proche d'abord", async () => {
    const { t, op, hippodromeId } = await reunionFictive(0);
    for (const date of ["2026-12-28", "2026-12-24"]) {
      const reunionId = await op.mutation(api.courses.creerReunion, { hippodromeId, date });
      await op.mutation(api.courses.creerCourse, { reunionId, numero: 1, nom: `TEST ${date}`, distanceM: 1400 });
    }
    const liste = await t.query(api.publiques.listeCourses, { filtre: "a-venir", aujourdhui: "2026-12-22", paginationOpts: PAGE });
    expect(liste.page.map((c) => c.date)).toEqual(["2026-12-24", "2026-12-28"]);
    const accueil = await t.query(api.publiques.accueil, { aujourdhui: "2026-12-22" });
    expect(accueil.aVenir.map((c) => c.nom)).toEqual(["TEST 2026-12-24", "TEST 2026-12-28"]);
    expect(accueil.chiffres).toMatchObject({ coursesAVenir: 2, coursesDuJour: 0, annee: 2026 });
    // Course d'essai du 20/12 (12 000 DT) ; les deux nouvelles n'ont pas d'allocation.
    expect(accueil.chiffres.dotationsAnneeMillimes).toBe(12_000_000);
  });

  test("une date mal formée est refusée", async () => {
    const { t } = await reunionFictive(0);
    await expect(t.query(api.publiques.accueil, { aujourdhui: "22/12/2026" })).rejects.toThrow(/DATE_INVALIDE/);
  });

  test("fiche cheval : résultat officiel seulement, entourage avec lien", async () => {
    const { t, op, courseId, chevaux, jockey } = await courseOfficielle();
    let fiche = await t.query(api.publiques.cheval, { ref: chevaux[0]! });
    expect(fiche?.courses[0]).toMatchObject({ place: null, statutCourse: "declaree" });
    expect(fiche?.bilan).toEqual({ courses: 0, victoires: 0, places: 0 });

    await op.mutation(api.courses.officialiser, { courseId });
    fiche = await t.query(api.publiques.cheval, { ref: chevaux[0]! });
    expect(fiche?.courses[0]).toMatchObject({ place: 1, jockey: { nom: "TEST Jockey", licenceId: jockey.licenceId } });
    expect(fiche?.bilan).toEqual({ courses: 1, victoires: 1, places: 1 });
    expect(fiche?.entraineur).toEqual({ nom: "TEST Entraîneur", licenceId: jockey.licenceEntraineur });
    expect(await t.query(api.publiques.cheval, { ref: "inconnu" })).toBeNull();
  });

  test("fiche licencié : par licence, rôle vérifié, sans numéro de licence", async () => {
    const { t, op, courseId, jockey } = await courseOfficielle();
    await op.mutation(api.courses.officialiser, { courseId });
    const fiche = await t.query(api.publiques.licencie, { ref: jockey.licenceId, role: "jockey" });
    expect(fiche).toMatchObject({ nom: "TEST Jockey", bilan: { courses: 1, victoires: 1, places: 1 } });
    expect(JSON.stringify(fiche)).not.toContain("TEST-J-1");
    // Une licence de jockey ne s'ouvre pas comme fiche d'entraîneur.
    expect(await t.query(api.publiques.licencie, { ref: jockey.licenceId, role: "entraineur" })).toBeNull();
    const entraineur = await t.query(api.publiques.licencie, { ref: jockey.licenceEntraineur, role: "entraineur" });
    expect(entraineur?.chevaux.map((c) => c.nom)).toEqual(["TEST Cheval 1"]);
    expect(entraineur?.bilan.victoires).toBe(1);
  });

  test("plan du site : ni course annulée ni licence inactive", async () => {
    const { t, op, courseId, jockey } = await courseOfficielle();
    await op.mutation(api.courses.officialiser, { courseId });
    const { hippodromeId } = await t.run(async (c) => ({ hippodromeId: (await c.db.query("hippodromes").first())!._id }));
    const reunionId = await op.mutation(api.courses.creerReunion, { hippodromeId, date: "2026-12-27" });
    const annulee = await op.mutation(api.courses.creerCourse, { reunionId, numero: 1, nom: "TEST annulée", distanceM: 1200 });
    await op.mutation(api.saisie.annulerCourse, { courseId: annulee });
    await t.run((c) => c.db.patch(jockey.licenceId, { statut: "suspendue" }));
    const plan = await t.query(api.publiques.planDuSite, {});
    expect(plan.courses.map((c) => c.id)).toEqual([courseId]);
    expect(plan.courses[0]?.modifie).toBe("2026-12-20");
    expect(plan.jockeys).toEqual([]);
    expect(plan.entraineurs).toEqual([{ id: jockey.licenceEntraineur, modifie: null }]);
  });
});

test("entretien : recopie la date de la réunion dans les anciennes courses", async () => {
  const { t, courseId } = await reunionFictive(0);
  await t.run((c) => c.db.patch(courseId, { date: undefined }));
  const r = await t.mutation(internal.entretien.datesCourses, {});
  expect(r).toMatchObject({ corrigees: 1, fini: true });
  expect((await t.run((c) => c.db.get(courseId)))?.date).toBe("2026-12-20");
  expect(await t.mutation(internal.entretien.datesCourses, {})).toMatchObject({ corrigees: 0 });
});

test("démonstration : anciennes adresses stables pour la recette", async () => {
  const { base } = await import("./test.setup");
  const t = base();
  await t.mutation(internal.demo.remplir, {});
  const ancien = (type: number) => `00000000-0000-4000-800${type}-000000000001`;
  expect((await t.query(api.courses.fichePublique, { ref: ancien(6) }))?.nom).toBe("TEST Prix de démonstration");
  expect((await t.query(api.publiques.cheval, { ref: ancien(5) }))?.nom).toBe("TEST Étoile");
  expect((await t.query(api.publiques.licencie, { ref: ancien(4), role: "jockey" }))?.bilan.victoires).toBe(1);
  expect((await t.query(api.publiques.licencie, { ref: ancien(3), role: "entraineur" }))?.chevaux).toHaveLength(4);
});

describe("rating public sur la fiche cheval", () => {
  test("les données de démonstration ont un rating calculé et publié", async () => {
    const t = base();
    await t.mutation(internal.demo.remplir, {});
    const f = await t.query(api.publiques.cheval, { ref: "00000000-0000-4000-8005-000000000001" });
    // Victoire à 57,5 kg : 100 − 2 × 2,5 = 95,0.
    expect(f?.rating).toMatchObject({ valeurCentiemes: 9500, dateEffet: "2026-12-20" });
    expect(f?.rating?.conversionsCentiemes).toMatchObject({ ifha: 8080, france: 8550 });
    const nonPartant = await t.query(api.publiques.cheval, { ref: "00000000-0000-4000-8005-000000000004" });
    expect(nonPartant?.rating).toBeNull();
  });
});
