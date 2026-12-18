import { ConvexError, v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { exigerRole } from "./lib/acces";
import { normaliserNom, verifierDate } from "./lib/formats";
import { sexeCheval } from "./schema";

/** Recherche par début de nom, sans tenir compte des accents ni de la casse. */
export const rechercher = query({
  args: { debutNom: v.string() },
  handler: async (ctx, { debutNom }) => {
    const debut = normaliserNom(debutNom);
    if (debut.length < 2) return [];
    return await ctx.db
      .query("chevaux")
      .withIndex("par_nomNormalise", (q) => q.gte("nomNormalise", debut).lt("nomNormalise", `${debut}\uffff`))
      .take(20);
  },
});

/** Fiche d'un cheval : rating courant et 20 dernières courses. */
export const fiche = query({
  args: { chevalId: v.id("chevaux") },
  handler: async (ctx, { chevalId }) => {
    const cheval = await ctx.db.get(chevalId);
    if (cheval === null) return null;
    const rating = cheval.ratingCourantId ? await ctx.db.get(cheval.ratingCourantId) : null;
    const partants = await ctx.db
      .query("partants")
      .withIndex("par_cheval", (q) => q.eq("chevalId", chevalId))
      .order("desc")
      .take(20);
    return { cheval, rating, partants };
  },
});

export const creer = mutation({
  args: {
    nom: v.string(),
    immatriculation: v.string(),
    dateNaissance: v.optional(v.string()),
    sexe: v.optional(sexeCheval),
    robe: v.optional(v.string()),
    race: v.optional(v.string()),
    paysNaissance: v.optional(v.string()),
    pere: v.optional(v.string()),
    mere: v.optional(v.string()),
    proprietaireId: v.optional(v.id("personnes")),
    entraineurId: v.optional(v.id("personnes")),
  },
  handler: async (ctx, args) => {
    await exigerRole(ctx, ["operateur", "administrateur"]);
    if (args.dateNaissance !== undefined) verifierDate(args.dateNaissance, "dateNaissance");
    const doublon = await ctx.db
      .query("chevaux")
      .withIndex("par_immatriculation", (q) => q.eq("immatriculation", args.immatriculation))
      .unique();
    if (doublon) throw new ConvexError({ code: "IMMATRICULATION_DEJA_PRISE" });
    return await ctx.db.insert("chevaux", { ...args, nomNormalise: normaliserNom(args.nom), statut: "actif" });
  },
});
