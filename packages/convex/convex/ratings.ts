import { ConvexError, v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import { mutation, query, type MutationCtx } from "./_generated/server";
import { exigerRole } from "./lib/acces";
import { valeurCheval, valeursCourse, VERSION_BAREME } from "./lib/calculRating";
import { verifierDate, verifierEntier } from "./lib/formats";

/** Participations lues par cheval pour retrouver ses 5 dernières courses officielles. */
const PARTICIPATIONS_LUES = 50;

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
    const precedent = await precedentPlusRecent(ctx, rating);
    if (precedent) throw new ConvexError({ code: "RATING_PLUS_ANCIEN_QUE_LE_COURANT" });
    await rendreCourant(ctx, rating, profil._id);
    return { dejaApprouve: false };
  },
});

/** Le rating courant du cheval s'il est plus récent que `rating`, sinon null. */
async function precedentPlusRecent(ctx: MutationCtx, rating: Doc<"ratings">) {
  const cheval = await ctx.db.get(rating.chevalId);
  if (cheval === null) throw new ConvexError({ code: "CHEVAL_INCONNU" });
  if (cheval.ratingCourantId === undefined) return null;
  const courant = await ctx.db.get(cheval.ratingCourantId);
  return courant && courant.dateEffet > rating.dateEffet ? courant : null;
}

/** L'ancien rating courant passe à « remplacé », celui-ci devient le rating courant. */
async function rendreCourant(ctx: MutationCtx, rating: Doc<"ratings">, profilId: Id<"profils"> | undefined) {
  const cheval = await ctx.db.get(rating.chevalId);
  if (cheval === null) throw new ConvexError({ code: "CHEVAL_INCONNU" });
  const precedentId = cheval.ratingCourantId;
  if (precedentId !== undefined) await ctx.db.patch(precedentId, { statut: "remplace" });
  await ctx.db.patch(rating._id, {
    statut: "approuve",
    approuveParProfilId: profilId,
    approuveLe: Date.now(),
    remplaceId: precedentId,
  });
  await ctx.db.patch(cheval._id, { ratingCourantId: rating._id });
}

/**
 * Historique des ratings d'un cheval, du plus récent au plus ancien. Il
 * contient des ratings non approuvés : réservé à l'opérateur et à
 * l'administrateur (le public ne voit que le rating approuvé de la fiche).
 */
export const historique = query({
  args: { chevalId: v.id("chevaux") },
  handler: async (ctx, { chevalId }) => {
    await exigerRole(ctx, ["operateur", "administrateur"]);
    return await ctx.db
      .query("ratings")
      .withIndex("par_cheval_dateEffet", (q) => q.eq("chevalId", chevalId))
      .order("desc")
      .take(100);
  },
});

/** Valeur publiée (approuvée) du cheval à la veille d'une date, en centièmes de kilo. */
async function valeurAvant(ctx: MutationCtx, chevalId: Id<"chevaux">, date: string): Promise<number | null> {
  const anciens = await ctx.db
    .query("ratings")
    .withIndex("par_cheval_dateEffet", (q) => q.eq("chevalId", chevalId).lt("dateEffet", date))
    .order("desc")
    .take(20);
  // « remplacé » : publié puis remplacé ; « calculé » ou « enregistré » : jamais publié.
  return anciens.find((r) => r.approuveLe !== undefined)?.valeurCentiemes ?? null;
}

/** Valeurs course du cheval, de la plus récente à la plus ancienne. */
async function valeursDuCheval(ctx: MutationCtx, chevalId: Id<"chevaux">) {
  const participations = await ctx.db
    .query("partants")
    .withIndex("par_cheval", (q) => q.eq("chevalId", chevalId))
    .order("desc")
    .take(PARTICIPATIONS_LUES);
  const lignes: { date: string; numero: number; courseId: Id<"courses">; valeur: number }[] = [];
  for (const p of participations) {
    if (p.valeurCourseCentiemes === undefined) continue;
    const course = await ctx.db.get(p.courseId);
    if (course === null || course.statut !== "officielle") continue;
    lignes.push({ date: course.date ?? "", numero: course.numero, courseId: course._id, valeur: p.valeurCourseCentiemes });
  }
  return lignes.sort((a, b) => b.date.localeCompare(a.date) || b.numero - a.numero);
}

/**
 * Après l'officialisation ou la correction d'une course :
 * 1. calcule la valeur course de chaque cheval classé (docs/RATINGS.md) et
 *    l'enregistre sur son partant ;
 * 2. recalcule la valeur de chaque cheval concerné et la publie aussitôt
 *    (décision de Fafa du 22/12/2026 : pas de relecture). La personne qui
 *    officialise est notée comme approbatrice.
 * Une correction remplace les calculs de la course ; un cheval qui n'a plus
 * assez de valeurs course perd la valeur issue de cette course. Si le cheval
 * a déjà une valeur plus récente (correction d'une ancienne course), le
 * nouveau calcul reste « calculé » et ne la remplace pas.
 * Appelé dans la même transaction que l'officialisation : tout ou rien.
 */
export async function calculerApresCourse(
  ctx: MutationCtx,
  course: Doc<"courses">,
  auteurProfilId: Id<"profils"> | undefined,
) {
  const partants = await ctx.db
    .query("partants")
    .withIndex("par_course_cheval", (q) => q.eq("courseId", course._id))
    .take(40);
  const dateEffet = course.date ?? (await ctx.db.get(course.reunionId))?.date;
  if (dateEffet === undefined) return 0;

  const lignes = [];
  for (const p of partants) {
    lignes.push({
      cle: p._id,
      place: p.statut === "couru" ? (p.placeOfficielle ?? null) : null,
      ecartCentiemes: p.ecartCentiemesLongueur ?? null,
      poidsG: p.poidsG ?? null,
      valeurAvantCentiemes: await valeurAvant(ctx, p.chevalId, dateEffet),
    });
  }
  const valeurs = valeursCourse(lignes, course.distanceM, course.piste ?? "plat");
  for (const p of partants) {
    const valeur = valeurs.get(p._id);
    if (valeur !== p.valeurCourseCentiemes) await ctx.db.patch(p._id, { valeurCourseCentiemes: valeur });
  }

  let publies = 0;
  for (const p of partants) {
    const cheval = await ctx.db.get(p.chevalId);
    if (cheval === null) continue;
    const anciens = (
      await ctx.db
        .query("ratings")
        .withIndex("par_cheval_dateEffet", (q) => q.eq("chevalId", p.chevalId).eq("dateEffet", dateEffet))
        .take(20)
    ).filter((r) => r.statut !== "remplace" && r.entrees?.courseId === course._id);
    // Ni valeur course ni valeur issue de cette course : rien à faire.
    if (!valeurs.has(p._id) && anciens.length === 0) continue;
    for (const r of anciens) {
      if (r._id !== cheval.ratingCourantId) await ctx.db.patch(r._id, { statut: "remplace" });
    }
    const historique = await valeursDuCheval(ctx, p.chevalId);
    const valeur = valeurCheval(historique.map((h) => h.valeur));
    if (valeur === null) {
      if (anciens.some((r) => r._id === cheval.ratingCourantId)) {
        await ctx.db.patch(cheval.ratingCourantId!, { statut: "remplace" });
        await ctx.db.patch(cheval._id, { ratingCourantId: undefined });
      }
      continue;
    }
    const ratingId = await ctx.db.insert("ratings", {
      chevalId: p.chevalId,
      valeurCentiemes: valeur,
      dateEffet,
      statut: "calcule",
      auteurProfilId,
      entrees: {
        bareme: VERSION_BAREME,
        courseId: course._id,
        valeursCourse: historique.slice(0, 3).map((h) => ({ courseId: h.courseId, valeurCentiemes: h.valeur })),
      },
    });
    const rating = (await ctx.db.get(ratingId))!;
    if ((await precedentPlusRecent(ctx, rating)) === null) {
      await rendreCourant(ctx, rating, auteurProfilId);
      publies += 1;
    }
  }
  return publies;
}
