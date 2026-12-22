import { describe, expect, test } from "vitest";
import { api } from "./_generated/api";
import { preparer, reunionFictive } from "./test.setup";

describe("droits d'accès", () => {
  test("un visiteur ne peut pas écrire", async () => {
    const { t } = await preparer();
    const hippodromeId = await t.run((c) => c.db.insert("hippodromes", { nom: "TEST", code: "T", pistes: [] }));
    await expect(t.mutation(api.courses.creerReunion, { hippodromeId, date: "2026-12-20" })).rejects.toThrow(
      /NON_CONNECTE/,
    );
  });

  test("un membre ne peut pas saisir de course", async () => {
    const { t, en } = await preparer();
    const hippodromeId = await t.run((c) => c.db.insert("hippodromes", { nom: "TEST", code: "T", pistes: [] }));
    await expect(
      en("membre").mutation(api.courses.creerReunion, { hippodromeId, date: "2026-12-20" }),
    ).rejects.toThrow(/INTERDIT/);
  });

  test("seul l'administrateur corrige un résultat officiel", async () => {
    const { en, courseId, partants } = await reunionFictive(2);
    const lignes = [
      { partantId: partants[0]!, statut: "couru" as const, placeArrivee: 1 },
      { partantId: partants[1]!, statut: "couru" as const, placeArrivee: 2 },
    ];
    await en("operateur").mutation(api.courses.enregistrerArrivee, { courseId, lignes });
    await en("operateur").mutation(api.courses.officialiser, { courseId });
    await expect(
      en("operateur").mutation(api.courses.corrigerResultat, { courseId, lignes, motif: "test" }),
    ).rejects.toThrow(/INTERDIT/);
  });
});

describe("formats", () => {
  test("refuse une date impossible et une heure mal écrite", async () => {
    const { t, en } = await preparer();
    const hippodromeId = await t.run((c) => c.db.insert("hippodromes", { nom: "TEST", code: "T", pistes: [] }));
    await expect(
      en("operateur").mutation(api.courses.creerReunion, { hippodromeId, date: "2026-02-30" }),
    ).rejects.toThrow(/DATE_INVALIDE/);
    const reunionId = await en("operateur").mutation(api.courses.creerReunion, { hippodromeId, date: "2026-02-28" });
    await expect(
      en("operateur").mutation(api.courses.creerCourse, {
        reunionId, numero: 1, nom: "TEST", distanceM: 1600, heureDepart: "25:00",
      }),
    ).rejects.toThrow(/HEURE_INVALIDE/);
  });

  test("refuse un poids non entier (grammes)", async () => {
    const { op, courseId, t } = await reunionFictive(0);
    const chevalId = await op.mutation(api.chevaux.creer, { nom: "TEST Poids", immatriculation: "TEST-P" });
    await expect(
      op.mutation(api.courses.ajouterPartant, { courseId, chevalId, poidsG: 57.5 }),
    ).rejects.toThrow(/ENTIER_INVALIDE/);
    expect(await t.run((c) => c.db.query("partants").collect())).toHaveLength(0);
  });

  test("une réunion est unique par hippodrome et par date", async () => {
    const { op, hippodromeId, reunionId } = await reunionFictive(0);
    expect(await op.mutation(api.courses.creerReunion, { hippodromeId, date: "2026-12-20" })).toBe(reunionId);
  });
});

describe("arrivée", () => {
  test("accepte un ex æquo et saute la place suivante", async () => {
    const { op, courseId, partants, t } = await reunionFictive(4);
    await op.mutation(api.courses.enregistrerArrivee, {
      courseId,
      lignes: [
        { partantId: partants[0]!, statut: "couru", placeArrivee: 1 },
        { partantId: partants[1]!, statut: "couru", placeArrivee: 1 },
        { partantId: partants[2]!, statut: "couru", placeArrivee: 3 },
        { partantId: partants[3]!, statut: "non_partant" },
      ],
    });
    const detail = await t.query(api.courses.detail, { courseId });
    expect(detail?.partants.map((p) => [p.placeOfficielle, p.exAequo])).toEqual([
      [1, true], [1, true], [3, false], [undefined, false],
    ]);
  });

  test("refuse un classement troué sans rien écrire", async () => {
    const { op, courseId, partants, t } = await reunionFictive(2);
    await expect(
      op.mutation(api.courses.enregistrerArrivee, {
        courseId,
        lignes: [
          { partantId: partants[0]!, statut: "couru", placeArrivee: 1 },
          { partantId: partants[1]!, statut: "couru", placeArrivee: 3 },
        ],
      }),
    ).rejects.toThrow(/CLASSEMENT_TROUE/);
    const tous = await t.run((c) => c.db.query("partants").collect());
    expect(tous.every((p) => p.statut === "declare" && p.placeArrivee === undefined)).toBe(true);
  });

  test("refuse une place pour un non-partant", async () => {
    const { op, courseId, partants } = await reunionFictive(1);
    await expect(
      op.mutation(api.courses.enregistrerArrivee, {
        courseId,
        lignes: [{ partantId: partants[0]!, statut: "non_partant", placeArrivee: 1 }],
      }),
    ).rejects.toThrow(/PLACE_INCOHERENTE/);
  });

  test("après officialisation, la saisie est verrouillée et la correction tracée", async () => {
    const { en, op, courseId, partants, t } = await reunionFictive(2);
    const lignes = [
      { partantId: partants[0]!, statut: "couru" as const, placeArrivee: 1 },
      { partantId: partants[1]!, statut: "couru" as const, placeArrivee: 2 },
    ];
    await op.mutation(api.courses.enregistrerArrivee, { courseId, lignes });
    await op.mutation(api.courses.officialiser, { courseId });
    await expect(op.mutation(api.courses.enregistrerArrivee, { courseId, lignes })).rejects.toThrow(
      /COURSE_VERROUILLEE/,
    );
    const admin = en("administrateur");
    await expect(
      admin.mutation(api.courses.corrigerResultat, { courseId, motif: "  ok ", lignes }),
    ).rejects.toThrow(/MOTIF_CORRECTION_MANQUANT/);
    await admin.mutation(api.courses.corrigerResultat, {
      courseId,
      motif: "TEST réclamation",
      lignes: [
        { partantId: partants[0]!, statut: "disqualifie", placeArrivee: 1, motif: "gêne" },
        { partantId: partants[1]!, statut: "couru", placeArrivee: 2 },
      ],
    });
    const decisions = await t.run((c) => c.db.query("decisionsResultat").collect());
    expect(decisions.map((d) => d.type)).toEqual(["arrivee", "officialisation", "correction"]);
    const premier = await t.run((c) => c.db.get(partants[0]!));
    expect(premier?.placeOfficielle).toBeUndefined();
  });
});

describe("lectures publiques", () => {
  test("programme et recherche sans compte", async () => {
    const { t, reunionId } = await reunionFictive(2);
    const prog = await t.query(api.courses.programme, { reunionId });
    expect(prog?.courses.map((c) => c.nom)).toEqual(["TEST Prix d'essai"]);
    const trouves = await t.query(api.chevaux.rechercher, { debutNom: "test chéval" });
    expect(trouves).toHaveLength(2);
    const page = await t.query(api.courses.reunionsEntre, {
      debut: "2026-12-01", fin: "2026-12-31", paginationOpts: { numItems: 10, cursor: null },
    });
    expect(page.page).toHaveLength(1);
  });
});
