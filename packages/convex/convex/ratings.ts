import { ConvexError, v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import { mutation, query, type MutationCtx } from "./_generated/server";
import { exigerRole } from "./lib/acces";
import { calculerRating, VERSION_ANCIEN_SITE, type Performance } from "./lib/calculRating";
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

/** Dernières courses officielles où le cheval a été classé, de la plus récente à la plus ancienne. */
async function performancesOfficielles(ctx: MutationCtx, chevalId: Id<"chevaux">) {
  const participations = await ctx.db
    .query("partants")
    .withIndex("par_cheval", (q) => q.eq("chevalId", chevalId))
    .order("desc")
    .take(PARTICIPATIONS_LUES);
  const reunions = new Map<Id<"reunions">, Doc<"reunions"> | null>();
  const lignes: { date: string; numero: number; perf: Performance; courseId: Id<"courses"> }[] = [];
  for (const p of participations) {
    if (p.statut !== "couru" || p.placeOfficielle === undefined) continue;
    const course = await ctx.db.get(p.courseId);
    if (course === null || course.statut !== "officielle") continue;
    if (!reunions.has(course.reunionId)) reunions.set(course.reunionId, await ctx.db.get(course.reunionId));
    const reunion = reunions.get(course.reunionId) ?? null;
    lignes.push({
      date: course.date ?? reunion?.date ?? "",
      numero: course.numero,
      courseId: course._id,
      perf: {
        place: p.placeOfficielle,
        ecartCentiemesLongueur: p.ecartCentiemesLongueur ?? null,
        poidsG: p.poidsG ?? null,
        etatTerrain: reunion?.etatTerrain ?? null,
        categorie: course.categorie ?? null,
      },
    });
  }
  lignes.sort((a, b) => b.date.localeCompare(a.date) || b.numero - a.numero);
  return lignes;
}

/**
 * Après l'officialisation ou la correction d'une course, calcule le rating de
 * chaque cheval classé avec la formule de l'ancien site et le publie aussitôt
 * (décision de Fafa du 22/12/2026 : pas de relecture). La personne qui
 * officialise est notée comme approbatrice. Un calcul précédent pour la même
 * course est remplacé ; un cheval déclassé par une correction est recalculé
 * sur ses autres courses, ou perd son rating s'il n'en a pas d'autre.
 * Exception : si le cheval a déjà un rating plus récent
 * (correction d'une ancienne course), le nouveau calcul reste « calculé » et
 * ne remplace pas le rating courant.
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
  let calcules = 0;
  for (const p of partants) {
    const cheval = await ctx.db.get(p.chevalId);
    if (cheval === null) continue;
    const anciens = (
      await ctx.db
        .query("ratings")
        .withIndex("par_cheval_dateEffet", (q) => q.eq("chevalId", p.chevalId).eq("dateEffet", dateEffet))
        .take(20)
    ).filter((r) => r.statut !== "remplace" && r.entrees?.courseId === course._id);
    const classe = p.statut === "couru" && p.placeOfficielle !== undefined;
    // Ni classé ni rating issu de cette course : rien à faire.
    if (!classe && anciens.length === 0) continue;
    // Les anciens calculs de cette course sont retirés ; le rating courant
    // l'est plus bas, par rendreCourant ou faute de nouveau calcul.
    for (const r of anciens) {
      if (r._id !== cheval.ratingCourantId) await ctx.db.patch(r._id, { statut: "remplace" });
    }
    const lignes = await performancesOfficielles(ctx, p.chevalId);
    const resultat = calculerRating(lignes.map((l) => l.perf));
    if (resultat === null) {
      // Déclassé (correction) sans autre course classée : plus de rating.
      if (anciens.some((r) => r._id === cheval.ratingCourantId)) {
        await ctx.db.patch(cheval.ratingCourantId!, { statut: "remplace" });
        await ctx.db.patch(cheval._id, { ratingCourantId: undefined });
      }
      continue;
    }
    const ratingId = await ctx.db.insert("ratings", {
      chevalId: p.chevalId,
      valeurCentiemes: resultat.valeurCentiemes,
      dateEffet,
      statut: "calcule",
      auteurProfilId,
      entrees: {
        formule: VERSION_ANCIEN_SITE,
        courseId: course._id,
        coursesRetenues: lignes.slice(0, resultat.coursesAnalysees).map((l) => l.courseId),
        confiance: resultat.confiance,
        ajustementsCentiemes: resultat.ajustementsCentiemes,
        conversionsCentiemes: resultat.conversionsCentiemes,
      },
    });
    const rating = (await ctx.db.get(ratingId))!;
    if ((await precedentPlusRecent(ctx, rating)) === null) await rendreCourant(ctx, rating, auteurProfilId);
    calcules += 1;
  }
  return calcules;
}
