import { convexTest } from "convex-test";
import { describe, expect, test } from "vitest";
import { lireSauvegarde, preparerLots } from "../scripts/lire-sauvegarde.mjs";
import { internal } from "./_generated/api";
import { decimalVersEntier } from "./lib/import";
import schema from "./schema";
import { modules } from "./test.setup";

const U = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

/** Extrait fictif au format de l'ancienne base (aucune donnée réelle). */
const ancienneBase = {
  users: [
    { id: U(1), first_name: "TEST", last_name: "Jockey", email: "ne-doit-pas-passer@example.invalid" },
    { id: U(2), first_name: "TEST", last_name: "Double", email: "x@example.invalid" },
  ],
  racecourses: [{ id: U(10), name: "TEST Hippodrome", code: "TST", location: "Ville TEST" }],
  jockeys: [{ id: U(20), user_id: U(1), license_number: "J-TEST-1", is_active: true }],
  trainers: [{ id: U(30), user_id: U(2), license_number: "E-TEST-1", is_active: true }],
  owners: [
    { id: U(40), user_id: U(2), registration_number: "P-TEST-1", is_active: true, colors_description: "bleu" },
    { id: U(41), user_id: null, stable_name: "TEST Écurie", is_active: true },
  ],
  horses: [
    { id: U(50), name: "TEST Étoile", registration_number: "TEST-H1", sex: "mare", owner_id: U(41), trainer_id: U(30), current_rating: "72.50", updated_at: "2025-08-01T10:00:00" },
    { id: U(51), name: "TEST Vent", registration_number: "TEST-H2", sex: "stallion", owner_id: U(40), trainer_id: U(30), current_rating: null },
  ],
  races: [
    { id: U(60), racecourse_id: U(10), race_date: "2025-08-02", race_number: 1, race_time: "14:30:00", name: "TEST Prix", distance_meters: 1600, prize_money: "4250", status: "finished", race_type: "flat" },
    { id: U(61), racecourse_id: U(10), race_date: "2025-08-02", race_number: 2, race_time: "15:00:00", name: "TEST Prix 2", distance_meters: 2000, prize_money: "3825.5", status: "scheduled" },
  ],
  race_entries: [
    { id: U(70), race_id: U(60), horse_id: U(50), jockey_id: U(20), weight_carried_kg: "55.5", cloth_number: 1, odds: "3.5", scratched: false },
  ],
  race_results: [
    { id: U(80), race_id: U(60), horse_id: U(50), jockey_id: U(20), position: 1, time_seconds: "97.25", lengths_behind: "0", disqualified: false },
    { id: U(81), race_id: U(60), horse_id: U(51), position: 2, time_seconds: "97.9", lengths_behind: "1.5", disqualified: false },
  ],
  tournaments: [{ id: U(90), name: "TEST Tournoi" }],
};

async function importer(t: ReturnType<typeof convexTest>, tables: unknown) {
  const bilans: Record<string, { crees: number; misAJour: number; rejets: unknown[] }> = {};
  for (const [etape, lignes] of preparerLots(tables) as [keyof typeof internal.importation, unknown[]][]) {
    bilans[etape] = await t.mutation(internal.importation[etape], { lignes } as never);
  }
  return bilans;
}

describe("conversion des décimaux", () => {
  test("sans virgule flottante ni arrondi silencieux", () => {
    expect(decimalVersEntier("57.5", 3)).toBe(57_500);
    expect(decimalVersEntier(55, 3)).toBe(55_000);
    expect(decimalVersEntier("72.50", 2)).toBe(7_250);
    expect(decimalVersEntier("0.1", 2)).toBe(10);
    expect(decimalVersEntier("3825.5", 3)).toBe(3_825_500);
    expect(decimalVersEntier(null, 2)).toBeNull();
    expect(() => decimalVersEntier("72.505", 2)).toThrow(/PRECISION_PERDUE/);
    expect(() => decimalVersEntier("abc", 2)).toThrow(/DECIMAL_INVALIDE/);
  });
});

describe("import de l'ancienne base", () => {
  test("convertit l'extrait et ne reprend ni comptes ni cotes", async () => {
    const t = convexTest(schema, modules);
    const bilans = await importer(t, ancienneBase);
    expect(Object.values(bilans).flatMap((b) => b.rejets)).toEqual([]);

    const tout = await t.run(async (c) => ({
      hippodromes: await c.db.query("hippodromes").collect(),
      reunions: await c.db.query("reunions").collect(),
      courses: await c.db.query("courses").collect(),
      personnes: await c.db.query("personnes").collect(),
      licences: await c.db.query("licences").collect(),
      chevaux: await c.db.query("chevaux").collect(),
      partants: await c.db.query("partants").collect(),
      ratings: await c.db.query("ratings").collect(),
      profils: await c.db.query("profils").collect(),
    }));
    expect(tout.reunions).toHaveLength(1); // deux courses le même jour, même hippodrome
    expect(tout.personnes.map((p) => p.nomAffiche).sort()).toEqual(["TEST Double", "TEST Jockey", "TEST Écurie"]);
    expect(tout.licences).toHaveLength(4); // « TEST Double » est entraîneur et propriétaire
    expect(tout.profils).toHaveLength(0);
    expect(JSON.stringify(tout)).not.toContain("example.invalid");
    expect(JSON.stringify(tout)).not.toContain("odds");

    const prix = tout.courses.find((c) => c.numero === 1)!;
    expect(prix).toMatchObject({ heureDepart: "14:30", allocationMillimes: 4_250_000, statut: "declaree", piste: "plat" });
    expect(tout.courses.find((c) => c.numero === 2)?.allocationMillimes).toBe(3_825_500);

    const etoile = tout.chevaux.find((c) => c.immatriculation === "TEST-H1")!;
    expect(etoile).toMatchObject({ sexe: "femelle", nomNormalise: "TEST ETOILE" });
    expect(etoile.ratingCourantId).toBeUndefined(); // ancien rating repris mais à approuver
    expect(tout.ratings).toMatchObject([{ valeurCentiemes: 7_250, statut: "enregistre", dateEffet: "2025-08-01" }]);

    const p1 = tout.partants.find((p) => p.chevalId === etoile._id)!;
    expect(p1).toMatchObject({ poidsG: 55_500, placeOfficielle: 1, tempsMs: 97_250, statut: "couru", dossard: 1 });
    const p2 = tout.partants.find((p) => p.chevalId !== etoile._id)!;
    expect(p2).toMatchObject({ placeOfficielle: 2 }); // résultat sans engagement
    expect(p2.ecartCentiemesLongueur).toBeUndefined(); // lengths_behind non repris (référence inconnue)
  });

  test("rejouer l'import ne crée aucun doublon", async () => {
    const t = convexTest(schema, modules);
    await importer(t, ancienneBase);
    const second = await importer(t, ancienneBase);
    expect(Object.values(second).reduce((n, b) => n + b.crees, 0)).toBe(0);
    const compte = await t.run(async (c) => [
      (await c.db.query("personnes").collect()).length,
      (await c.db.query("partants").collect()).length,
      (await c.db.query("ratings").collect()).length,
      (await c.db.query("reunions").collect()).length,
    ]);
    expect(compte).toEqual([3, 2, 1, 1]);
  });

  test("signale un classement incohérent sans le corriger", async () => {
    const t = convexTest(schema, modules);
    const base = structuredClone(ancienneBase);
    base.race_results[1]!.position = 3;
    const bilans = await importer(t, base);
    expect(bilans.resultats!.rejets).toEqual([expect.objectContaining({ motif: expect.stringContaining("CLASSEMENT_TROUE") })]);
  });

  // Contrôle sur la vraie sauvegarde, en local seulement (elle contient des
  // données personnelles et n'est pas dans le dépôt) :
  //   TJC_SAUVEGARDE=/chemin/tjc-backup-20261218 npx vitest run importation
  test.skipIf(!process.env.TJC_SAUVEGARDE)("sauvegarde réelle : totaux rapprochés", async () => {
    const tables = lireSauvegarde(process.env.TJC_SAUVEGARDE!) as Record<string, unknown[]>;
    const t = convexTest(schema, modules);
    const bilans = await importer(t, tables);
    const rapport = Object.fromEntries(
      Object.entries(bilans).map(([k, b]) => [k, { crees: b.crees, majs: b.misAJour, rejets: b.rejets }]),
    );
    console.log(JSON.stringify(rapport, null, 1));
    const n = await t.run(async (c) => ({
      hippodromes: (await c.db.query("hippodromes").collect()).length,
      courses: (await c.db.query("courses").collect()).length,
      chevaux: (await c.db.query("chevaux").collect()).length,
      licences: (await c.db.query("licences").collect()).length,
      partants: (await c.db.query("partants").collect()).length,
    }));
    console.log(JSON.stringify(n));
    expect(n.hippodromes).toBe(tables.racecourses!.length);
    expect(n.courses).toBe(tables.races!.length);
    expect(n.chevaux).toBe(tables.horses!.length);
    // Chaque ligne lue est soit importée, soit rejetée avec son motif.
    expect(n.licences + bilans.personnes!.rejets.length).toBe(
      tables.jockeys!.length + tables.trainers!.length + tables.owners!.length,
    );
    const second = await importer(t, tables);
    expect(Object.values(second).reduce((s, b) => s + b.crees, 0)).toBe(0);
  });
});
