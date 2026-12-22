import { v } from "convex/values";
import { query } from "./_generated/server";
import { exigerRole } from "./lib/acces";
import { MAX_PARTANTS } from "./courses";

/** Au-delà, les compteurs s'arrêtent : la page affiche « 200+ ». */
const PLAFOND = 200;

type Gravite = "attention" | "critique";

/**
 * Supervision métier (administrateurs), calculée dans Convex : dernières et
 * prochaines réunions, arrivées en retard, résultats à officialiser,
 * classements incohérents, ratings en attente. `aujourdhui` (AAAA-MM-JJ,
 * heure de Tunis) est fourni par le site : une requête Convex ne lit pas
 * l'horloge pour rester en cache.
 */
export const etat = query({
  args: { aujourdhui: v.string() },
  handler: async (ctx, { aujourdhui }) => {
    await exigerRole(ctx, ["administrateur"]);
    const derniere = await ctx.db
      .query("reunions")
      .withIndex("par_date", (q) => q.lte("date", aujourdhui))
      .order("desc")
      .first();
    const prochaine = await ctx.db
      .query("reunions")
      .withIndex("par_date", (q) => q.gt("date", aujourdhui))
      .first();

    // Courses passées encore « programmées » : arrivée non saisie.
    let enRetard = 0;
    const passees = ctx.db
      .query("reunions")
      .withIndex("par_date", (q) => q.lt("date", aujourdhui))
      .order("desc");
    for await (const r of passees) {
      const courses = await ctx.db
        .query("courses")
        .withIndex("par_reunion_numero", (q) => q.eq("reunionId", r._id))
        .take(30);
      enRetard += courses.filter((c) => c.statut === "programmee").length;
      if (enRetard >= PLAFOND) break;
    }

    const declarees = await ctx.db
      .query("courses")
      .withIndex("par_statut", (q) => q.eq("statut", "declaree"))
      .take(PLAFOND);
    const officielles = await ctx.db
      .query("courses")
      .withIndex("par_statut", (q) => q.eq("statut", "officielle"))
      .order("desc")
      .take(PLAFOND);
    // Une course officielle sans aucun cheval classé est suspecte.
    let incoherentes = 0;
    for (const c of officielles) {
      const partants = await ctx.db
        .query("partants")
        .withIndex("par_course_cheval", (q) => q.eq("courseId", c._id))
        .take(MAX_PARTANTS);
      if (!partants.some((p) => p.placeOfficielle !== undefined)) incoherentes++;
    }
    const ratingsEnAttente = (
      await ctx.db
        .query("ratings")
        .withIndex("par_statut", (q) => q.eq("statut", "calcule"))
        .take(PLAFOND)
    ).length;

    const alertes: { code: string; gravite: Gravite; message: string }[] = [];
    if (enRetard > 0) {
      alertes.push({ code: "ARRIVEES_EN_RETARD", gravite: "attention", message: `${enRetard} course(s) passée(s) sans arrivée saisie.` });
    }
    if (incoherentes > 0) {
      alertes.push({ code: "RESULTATS_INCOHERENTS", gravite: "critique", message: `${incoherentes} résultat(s) officiel(s) sans aucun cheval classé.` });
    }
    const statut: "ok" | Gravite = alertes.some((a) => a.gravite === "critique") ? "critique" : alertes.length ? "attention" : "ok";
    return {
      statut,
      alertes,
      derniereReunion: derniere?.date ?? null,
      prochaineReunion: prochaine?.date ?? null,
      arriveesEnRetard: enRetard,
      aOfficialiser: declarees.length,
      resultatsIncoherents: incoherentes,
      ratingsEnAttente,
      plafond: PLAFOND,
    };
  },
});
