import { convexTest } from "convex-test";
import type { FunctionReference } from "convex/server";
import { describe, expect, test } from "vitest";
import { ancienneBaseFictive } from "../scripts/ancienne-base-fictive.mjs";
import { decouper, rapprocher, transferer } from "../scripts/transfert.mjs";
import { internal } from "./_generated/api";
import schema from "./schema";
import { modules } from "./test.setup";

/** Exécute une fonction interne comme le ferait `npx convex run`. */
function appelerAvec(t: ReturnType<typeof convexTest>) {
  return async (nom: string, args: Record<string, unknown>) => {
    const [module, fonction] = nom.split(":") as [string, string];
    const refs = internal as unknown as Record<string, Record<string, FunctionReference<"query" | "mutation", "internal">>>;
    const ref = refs[module]![fonction]!;
    return module === "rapprochement"
      ? t.query(ref as FunctionReference<"query", "internal">, args)
      : t.mutation(ref as FunctionReference<"mutation", "internal">, args);
  };
}

const petite = () => ancienneBaseFictive({ hippodromes: 2, dates: 2, coursesParReunion: 3, chevaux: 40, partantsParCourse: 8 });

describe("découpage en lots", () => {
  test("une arrivée n'est jamais coupée entre deux lots", () => {
    const { race_results } = ancienneBaseFictive();
    const lots = decouper("resultats", race_results, 25);
    const courseDe = new Map<string, number>();
    lots.forEach((lot, i) => {
      for (const r of lot as { race_id: string }[]) {
        expect(courseDe.get(r.race_id) ?? i).toBe(i);
        courseDe.set(r.race_id, i);
      }
    });
    expect(lots.flat()).toHaveLength(race_results.length);
  });

  test("les autres étapes sont coupées à la taille demandée", () => {
    const lots = decouper("chevaux", Array.from({ length: 250 }, (_, i) => i), 100);
    expect(lots.map((l) => l.length)).toEqual([100, 100, 50]);
  });
});

describe("transfert reprenable et rapprochement", () => {
  test("interruption, reprise, puis rejeu : aucun doublon, rapprochement conforme", async () => {
    const t = convexTest(schema, modules);
    const appeler = appelerAvec(t);
    const source = petite();

    const premier = await transferer(appeler, source, { arretApres: 3 });
    expect(premier.interrompu).toBe(true);
    expect((await rapprocher(appeler, source)).conforme).toBe(false);

    const reprise = await transferer(appeler, source);
    expect(reprise.interrompu).toBe(false);
    expect(reprise.etapes.flatMap((e) => e.rejets)).toEqual([]);

    const rejeu = await transferer(appeler, source);
    expect(rejeu.etapes.reduce((n, e) => n + e.crees, 0)).toBe(0);

    const rapport = await rapprocher(appeler, source);
    for (const ligne of rapport.tables) {
      expect(ligne, ligne.table).toMatchObject({ manquants: 0, enTrop: 0, differents: 0 });
      expect(ligne.convex, ligne.table).toBe(ligne.source);
    }
    expect(rapport.conforme).toBe(true);
  });

  test("un écart est détecté : document modifié après import", async () => {
    const t = convexTest(schema, modules);
    const appeler = appelerAvec(t);
    const source = petite();
    await transferer(appeler, source);
    await t.run(async (ctx) => {
      const cheval = await ctx.db.query("chevaux").first();
      await ctx.db.patch(cheval!._id, { immatriculation: "ALTERE" });
    });
    const rapport = await rapprocher(appeler, source);
    expect(rapport.conforme).toBe(false);
    expect(rapport.tables.find((l) => l.table === "chevaux")).toMatchObject({ differents: 1, manquants: 0 });
  });

  test("les données fictives n'ont ni e-mail ni téléphone", () => {
    const texte = JSON.stringify(ancienneBaseFictive());
    expect(texte).not.toMatch(/@|email|phone|telephone/i);
    expect(ancienneBaseFictive().horses.every((c) => c.name.startsWith("TEST"))).toBe(true);
  });
});
