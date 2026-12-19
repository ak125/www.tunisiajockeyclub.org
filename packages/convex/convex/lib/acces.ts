import { ConvexError } from "convex/values";
import type { Doc } from "../_generated/dataModel";
import type { QueryCtx } from "../_generated/server";

export type Role = Doc<"profils">["role"];

/** Profil du compte connecté, ou null pour un visiteur. */
export async function profilCourant(ctx: QueryCtx): Promise<Doc<"profils"> | null> {
  const identite = await ctx.auth.getUserIdentity();
  if (identite === null) return null;
  return await ctx.db
    .query("profils")
    .withIndex("par_token", (q) => q.eq("tokenIdentifier", identite.tokenIdentifier))
    .unique();
}

/**
 * Refuse l'appel si le compte n'a pas l'un des rôles demandés. Le contrôle se
 * fait côté serveur, dans chaque fonction qui écrit.
 */
export async function exigerRole(ctx: QueryCtx, roles: Role[]): Promise<Doc<"profils">> {
  const profil = await profilCourant(ctx);
  if (profil === null) throw new ConvexError({ code: "NON_CONNECTE" });
  if (!roles.includes(profil.role)) throw new ConvexError({ code: "INTERDIT", role: profil.role });
  return profil;
}
