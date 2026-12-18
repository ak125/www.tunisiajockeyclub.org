/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import type { Id } from "./_generated/dataModel";
import schema from "./schema";

export const modules = import.meta.glob("./**/!(*.*.*)*.*s");

export type Role = "membre" | "operateur" | "administrateur";

/** Base Convex en mémoire, avec un compte par rôle. */
export async function preparer() {
  const t = convexTest(schema, modules);
  const comptes = {} as Record<Role, Id<"profils">>;
  for (const role of ["membre", "operateur", "administrateur"] as const) {
    comptes[role] = await t.run((ctx) =>
      ctx.db.insert("profils", { tokenIdentifier: `test|${role}`, role }),
    );
  }
  const en = (role: Role) => t.withIdentity({ tokenIdentifier: `test|${role}` });
  return { t, comptes, en };
}

/** Une réunion fictive, une course et des chevaux nommés TEST. */
export async function reunionFictive(nbChevaux = 4) {
  const ctx = await preparer();
  const op = ctx.en("operateur");
  const hippodromeId = await ctx.t.run((c) =>
    c.db.insert("hippodromes", { nom: "TEST Hippodrome", code: "TST", pistes: ["plat"] }),
  );
  const { api } = await import("./_generated/api");
  const reunionId = await op.mutation(api.courses.creerReunion, { hippodromeId, date: "2026-12-20" });
  const courseId = await op.mutation(api.courses.creerCourse, {
    reunionId,
    numero: 1,
    nom: "TEST Prix d'essai",
    heureDepart: "14:35",
    distanceM: 1600,
    allocationMillimes: 12_000_000,
  });
  const chevaux: Id<"chevaux">[] = [];
  const partants: Id<"partants">[] = [];
  for (let i = 1; i <= nbChevaux; i++) {
    const chevalId = await op.mutation(api.chevaux.creer, { nom: `TEST Cheval ${i}`, immatriculation: `TEST-${i}` });
    chevaux.push(chevalId);
    partants.push(await op.mutation(api.courses.ajouterPartant, { courseId, chevalId, dossard: i, poidsG: 57_500 }));
  }
  return { ...ctx, op, hippodromeId, reunionId, courseId, chevaux, partants };
}
