/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import { registerCore, sessionIdentity } from "@convex-dev/auth/test";
import { registerPassword } from "@convex-dev/auth/components/password/test";
import { registerUsername } from "@convex-dev/auth/components/username/test";
import { api, internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import schema from "./schema";

export const modules = import.meta.glob("./**/!(*.*.*)*.*s");

export type Role = "membre" | "operateur" | "administrateur";

/** Mot de passe des comptes de test (jamais utilisé hors des tests). */
export const MOT_DE_PASSE_TEST = "TEST-mot-de-passe-long";

/** Base Convex en mémoire, avec les composants de Convex Auth. */
export function base() {
  const t = convexTest(schema, modules);
  registerCore(t);
  registerPassword(t);
  registerUsername(t);
  return t;
}

type Base = ReturnType<typeof base>;

/** Crée un compte (mot de passe déjà changé, sauf demande contraire). */
export async function creerCompte(
  t: Base,
  identifiant: string,
  role: Role,
  { provisoire = false, motDePasse = MOT_DE_PASSE_TEST } = {},
) {
  const profilId = await t.mutation(internal.comptes.creerInterne, {
    identifiant,
    nomAffiche: `TEST ${identifiant}`,
    role,
    motDePasse,
  });
  if (!provisoire) await t.run((c) => c.db.patch(profilId, { motDePasseProvisoire: false }));
  return profilId;
}

/** Ouvre une vraie session Convex Auth et renvoie un client qui l'utilise. */
export async function connecter(t: Base, identifiant: string, motDePasse = MOT_DE_PASSE_TEST) {
  const r = await t.mutation(api.auth.signInWithUsernamePassword, { username: identifiant, password: motDePasse });
  if (r.status !== "complete") throw new Error(`Connexion refusée : ${JSON.stringify(r.userError)}`);
  return t.withIdentity(sessionIdentity(r.tokens));
}

/** Base Convex en mémoire, avec un compte connecté par rôle. */
export async function preparer() {
  const t = base();
  const comptes = {} as Record<Role, Id<"profils">>;
  const sessions = {} as Record<Role, Awaited<ReturnType<typeof connecter>>>;
  for (const role of ["membre", "operateur", "administrateur"] as const) {
    comptes[role] = await creerCompte(t, `test-${role}`, role);
    sessions[role] = await connecter(t, `test-${role}`);
  }
  const en = (role: Role) => sessions[role];
  return { t, comptes, en };
}

/** Une réunion fictive, une course et des chevaux nommés TEST. */
export async function reunionFictive(nbChevaux = 4) {
  const ctx = await preparer();
  const op = ctx.en("operateur");
  const hippodromeId = await ctx.t.run((c) =>
    c.db.insert("hippodromes", { nom: "TEST Hippodrome", code: "TST", pistes: ["plat"] }),
  );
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
