import { getAuthUserId } from "@convex-dev/auth/server";
import { ConvexError } from "convex/values";
import type { Doc } from "../_generated/dataModel";
import type { QueryCtx } from "../_generated/server";

export type Role = Doc<"profils">["role"];

/**
 * Profil du compte connecté (session Convex Auth vivante), ou null pour un
 * visiteur. Une session révoquée ou expirée donne null.
 */
export async function profilCourant(ctx: QueryCtx): Promise<Doc<"profils"> | null> {
  const userId = await getAuthUserId(ctx);
  if (userId === null) return null;
  return await ctx.db
    .query("profils")
    .withIndex("par_user", (q) => q.eq("userId", userId))
    .unique();
}

/**
 * Refuse l'appel si le compte n'est pas actif, doit encore changer son mot de
 * passe provisoire, ou n'a pas l'un des rôles demandés. Le contrôle se fait
 * côté serveur, dans chaque fonction protégée.
 */
export async function exigerRole(ctx: QueryCtx, roles: Role[]): Promise<Doc<"profils">> {
  const profil = await profilCourant(ctx);
  if (profil === null) throw new ConvexError({ code: "NON_CONNECTE" });
  if (!profil.actif) throw new ConvexError({ code: "COMPTE_DESACTIVE" });
  if (profil.motDePasseProvisoire) throw new ConvexError({ code: "MOT_DE_PASSE_A_CHANGER" });
  if (!roles.includes(profil.role)) throw new ConvexError({ code: "INTERDIT", role: profil.role });
  return profil;
}
