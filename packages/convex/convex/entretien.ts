import { v } from "convex/values";
import { internalMutation } from "./_generated/server";

/**
 * Recopie la date de la réunion dans les courses qui n'en ont pas encore
 * (données antérieures à l'étape M3). Rejouable sans effet : une course déjà
 * datée n'est pas touchée. Par lots, pour rester dans les limites d'une
 * mutation ; le déploiement l'appelle jusqu'à `fini: true`.
 */
export const datesCourses = internalMutation({
  args: { curseur: v.optional(v.union(v.string(), v.null())) },
  returns: v.object({ corrigees: v.number(), fini: v.boolean(), curseur: v.string() }),
  handler: async (ctx, { curseur }) => {
    const page = await ctx.db.query("courses").paginate({ numItems: 200, cursor: curseur ?? null });
    let corrigees = 0;
    for (const c of page.page) {
      const reunion = await ctx.db.get(c.reunionId);
      if (reunion !== null && c.date !== reunion.date) {
        await ctx.db.patch(c._id, { date: reunion.date });
        corrigees++;
      }
    }
    return { corrigees, fini: page.isDone, curseur: page.continueCursor };
  },
});
