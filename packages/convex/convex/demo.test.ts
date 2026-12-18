import { convexTest } from "convex-test";
import { expect, test } from "vitest";
import { api, internal } from "./_generated/api";
import schema from "./schema";
import { modules } from "./test.setup";

test("les données de démonstration sont rejouables et lisibles par la fiche publique", async () => {
  const t = convexTest(schema, modules);
  const premier = await t.mutation(internal.demo.remplir, {});
  expect(premier.cree).toBe(true);
  expect((await t.mutation(internal.demo.remplir, {})).cree).toBe(false);

  const fiche = await t.query(api.courses.fichePublique, { ref: premier.courseIds[0]! });
  expect(fiche).toMatchObject({ nom: "TEST Prix de démonstration", statut: "officielle", date: "2026-12-20", allocationMillimes: 12_000_000 });
  expect(fiche?.partants.map((p) => [p.placeOfficielle, p.exAequo])).toEqual([[1, false], [2, true], [2, true], [null, false]]);
  expect(JSON.stringify(fiche)).not.toMatch(/profil|licence|tokenIdentifier/);
});

test("la fiche publique retrouve une course par son ancien UUID", async () => {
  const t = convexTest(schema, modules);
  const { courseIds } = await t.mutation(internal.demo.remplir, {});
  const ancien = "00000000-0000-4000-8006-000000000001";
  await t.run((c) => c.db.patch(courseIds[1]!, { ancienId: ancien }));
  expect((await t.query(api.courses.fichePublique, { ref: ancien }))?.nom).toBe("TEST Prix à venir");
  expect(await t.query(api.courses.fichePublique, { ref: "inconnue" })).toBeNull();
});
