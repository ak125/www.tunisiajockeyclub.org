import { ConvexError, v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { exigerRole } from "./lib/acces";
import { verifierDate, verifierEntier } from "./lib/formats";

/**
 * Enregistre une nouvelle valeur de rating, calculée ou saisie. Elle ne
 * devient le rating courant du cheval qu'après approbation.
 */
export const proposer = mutation({
  args: {
    chevalId: v.id("chevaux"),
    valeurCentiemes: v.number(),
    dateEffet: v.string(),
    baremeId: v.optional(v.id("baremes")),
    entrees: v.optional(v.any()),
    calcule: v.boolean(),
  },
  handler: async (ctx, { calcule, ...args }) => {
    const profil = await exigerRole(ctx, ["operateur", "administrateur"]);
    verifierEntier(args.valeurCentiemes, "valeurCentiemes");
    verifierDate(args.dateEffet, "dateEffet");
    if ((await ctx.db.get(args.chevalId)) === null) throw new ConvexError({ code: "CHEVAL_INCONNU" });
    return await ctx.db.insert("ratings", {
      ...args,
      statut: calcule ? "calcule" : "enregistre",
      auteurProfilId: profil._id,
    });
  },
});

/**
 * Approuve un rating : l'ancien rating courant passe à « remplacé », le
 * nouveau devient « approuvé » et la fiche du cheval pointe dessus. Les trois
 * écritures font partie de la même transaction Convex : si l'une échoue,
 * aucune n'est appliquée. Rappeler la fonction sur un rating déjà approuvé
 * ne change rien (réponse perdue, double clic).
 */
export const approuver = mutation({
  args: { ratingId: v.id("ratings") },
  handler: async (ctx, { ratingId }) => {
    const profil = await exigerRole(ctx, ["administrateur"]);
    const rating = await ctx.db.get(ratingId);
    if (rating === null) throw new ConvexError({ code: "RATING_INCONNU" });
    if (rating.statut === "approuve") return { dejaApprouve: true };
    if (rating.statut === "remplace") throw new ConvexError({ code: "RATING_REMPLACE" });

    const cheval = await ctx.db.get(rating.chevalId);
    if (cheval === null) throw new ConvexError({ code: "CHEVAL_INCONNU" });
    const precedentId = cheval.ratingCourantId;
    if (precedentId !== undefined) {
      const precedent = await ctx.db.get(precedentId);
      if (precedent && precedent.dateEffet > rating.dateEffet) {
        throw new ConvexError({ code: "RATING_PLUS_ANCIEN_QUE_LE_COURANT" });
      }
      await ctx.db.patch(precedentId, { statut: "remplace" });
    }
    await ctx.db.patch(ratingId, {
      statut: "approuve",
      approuveParProfilId: profil._id,
      approuveLe: Date.now(),
      remplaceId: precedentId,
    });
    await ctx.db.patch(cheval._id, { ratingCourantId: ratingId });
    return { dejaApprouve: false };
  },
});

/** Historique des ratings d'un cheval, du plus récent au plus ancien. */
export const historique = query({
  args: { chevalId: v.id("chevaux") },
  handler: async (ctx, { chevalId }) => {
    return await ctx.db
      .query("ratings")
      .withIndex("par_cheval_dateEffet", (q) => q.eq("chevalId", chevalId))
      .order("desc")
      .take(100);
  },
});
