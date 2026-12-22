import { ConvexError, v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import { mutation, query, type QueryCtx } from "./_generated/server";
import {
  champsCourse,
  courseModifiable,
  MAX_PARTANTS,
  reunionDuJour,
  verifierCourse,
} from "./courses";
import { exigerRole } from "./lib/acces";
import { verifierDate, verifierEntier } from "./lib/formats";

/**
 * Saisie des courses (étape M2 : remplace /api/admin/courses de NestJS).
 * Réservée aux opérateurs et aux administrateurs ; chaque fonction vérifie
 * le rôle côté serveur. Les arrivées passent par `courses:enregistrerArrivee`,
 * l'officialisation et les corrections par `courses:officialiser` et
 * `courses:corrigerResultat`.
 */

const SAISIE = ["operateur", "administrateur"] as const;
const MAX_LISTE = 1000;

// ---------------------------------------------------------------- lectures

/** Listes des formulaires : hippodromes, chevaux actifs, jockeys licenciés actifs. */
export const choix = query({
  args: {},
  handler: async (ctx) => {
    await exigerRole(ctx, [...SAISIE]);
    const hippodromes = await ctx.db.query("hippodromes").take(MAX_LISTE);
    const chevaux = (await ctx.db.query("chevaux").withIndex("par_nomNormalise").take(MAX_LISTE)).filter(
      (c) => c.statut === "actif",
    );
    const jockeys = [];
    for (const type of ["jockey", "apprenti"] as const) {
      const licences = await ctx.db
        .query("licences")
        .withIndex("par_type_statut", (q) => q.eq("type", type).eq("statut", "active"))
        .take(MAX_LISTE);
      for (const l of licences) {
        const personne = await ctx.db.get(l.personneId);
        if (personne) jockeys.push({ id: personne._id, nom: personne.nomAffiche, licence: l.numero });
      }
    }
    return {
      hippodromes: hippodromes.map((h) => ({ id: h._id, nom: h.nom })).sort(parNom),
      chevaux: chevaux.map((c) => ({ id: c._id, nom: c.nom, immatriculation: c.immatriculation })),
      jockeys: jockeys.sort(parNom),
    };
  },
});

/** Courses des réunions à partir d'une date (par défaut, les 60 dernières réunions). */
export const listeCourses = query({
  args: { depuis: v.optional(v.string()) },
  handler: async (ctx, { depuis }) => {
    await exigerRole(ctx, [...SAISIE]);
    if (depuis !== undefined) verifierDate(depuis, "depuis");
    const reunions = await ctx.db
      .query("reunions")
      .withIndex("par_date", (q) => (depuis === undefined ? q : q.gte("date", depuis)))
      .order("desc")
      .take(60);
    const lignes = [];
    for (const r of reunions) {
      const hippodrome = await ctx.db.get(r.hippodromeId);
      const courses = await ctx.db
        .query("courses")
        .withIndex("par_reunion_numero", (q) => q.eq("reunionId", r._id))
        .take(30);
      for (const c of courses) {
        const partants = await partantsDe(ctx, c._id);
        lignes.push({
          id: c._id,
          nom: c.nom,
          numero: c.numero,
          date: r.date,
          heure: c.heureDepart ?? null,
          hippodrome: hippodrome?.nom ?? null,
          statut: c.statut,
          partants: partants.filter((p) => p.statut !== "non_partant").length,
          arriveeSaisie: c.statut === "declaree" || c.statut === "officielle",
        });
      }
    }
    return lignes;
  },
});

/** Fiche de saisie d'une course : champs, partants, arrivée et historique des décisions. */
export const course = query({
  // Chaîne libre (adresse de la page) : un identifiant mal formé donne null, comme une course inconnue.
  args: { courseId: v.string() },
  handler: async (ctx, args) => {
    await exigerRole(ctx, [...SAISIE]);
    const courseId = ctx.db.normalizeId("courses", args.courseId);
    const c = courseId === null ? null : await ctx.db.get(courseId);
    if (courseId === null || c === null) return null;
    const reunion = await ctx.db.get(c.reunionId);
    const hippodrome = reunion ? await ctx.db.get(reunion.hippodromeId) : null;
    const partants = await partantsDe(ctx, courseId);
    const lignes = await Promise.all(
      partants.map(async (p) => ({
        partantId: p._id,
        chevalId: p.chevalId,
        cheval: (await ctx.db.get(p.chevalId))?.nom ?? null,
        jockeyId: p.jockeyId ?? null,
        jockey: p.jockeyId ? ((await ctx.db.get(p.jockeyId))?.nomAffiche ?? null) : null,
        dossard: p.dossard ?? null,
        corde: p.corde ?? null,
        poidsG: p.poidsG ?? null,
        statut: p.statut,
        placeArrivee: p.placeArrivee ?? null,
        exAequo: p.exAequo ?? false,
        tempsMs: p.tempsMs ?? null,
        ecartTexte: p.ecartTexte ?? null,
        motif: p.motif ?? null,
      })),
    );
    lignes.sort((a, b) => (a.dossard ?? MAX_PARTANTS + 1) - (b.dossard ?? MAX_PARTANTS + 1));
    const decisions = await ctx.db
      .query("decisionsResultat")
      .withIndex("par_course", (q) => q.eq("courseId", courseId))
      .order("desc")
      .take(50);
    const historique = await Promise.all(
      decisions.map(async (d) => ({
        type: d.type,
        le: d.le,
        motif: d.motif ?? null,
        auteur: (await ctx.db.get(d.auteurProfilId))?.nomAffiche ?? null,
      })),
    );
    return {
      id: c._id,
      nom: c.nom,
      numero: c.numero,
      date: reunion?.date ?? null,
      heureDepart: c.heureDepart ?? null,
      hippodromeId: reunion?.hippodromeId ?? null,
      hippodrome: hippodrome?.nom ?? null,
      distanceM: c.distanceM,
      piste: c.piste ?? null,
      type: c.type ?? null,
      categorie: c.categorie ?? null,
      conditions: c.conditions ?? null,
      etatTerrain: reunion?.etatTerrain ?? null,
      allocationMillimes: c.allocationMillimes ?? null,
      partantsMax: c.partantsMax ?? null,
      statut: c.statut,
      partants: lignes,
      historique,
    };
  },
});

// ---------------------------------------------------------------- écritures

/** Crée une course ; la réunion (hippodrome + date) est créée si besoin. */
export const creerCourse = mutation({
  args: { hippodromeId: v.id("hippodromes"), date: v.string(), ...champsCourse },
  handler: async (ctx, { hippodromeId, date, ...champs }) => {
    await exigerRole(ctx, [...SAISIE]);
    const reunionId = await reunionDuJour(ctx, hippodromeId, date);
    await verifierCourse(ctx, reunionId, champs);
    return await ctx.db.insert("courses", { reunionId, date, ...champs, statut: "programmee" });
  },
});

/**
 * Modifie une course tant que son arrivée n'est pas saisie : changer
 * l'hippodrome ou la date la déplace dans la réunion correspondante.
 */
export const modifierCourse = mutation({
  args: { courseId: v.id("courses"), hippodromeId: v.id("hippodromes"), date: v.string(), ...champsCourse },
  handler: async (ctx, { courseId, hippodromeId, date, ...champs }) => {
    await exigerRole(ctx, [...SAISIE]);
    const c = await courseModifiable(ctx, courseId);
    if (c.statut !== "programmee") throw new ConvexError({ code: "ARRIVEE_DEJA_SAISIE" });
    const reunionId = await reunionDuJour(ctx, hippodromeId, date);
    await verifierCourse(ctx, reunionId, champs, courseId);
    await ctx.db.patch(courseId, { ...vider(champs), reunionId, date });
    return null;
  },
});

/** Annule une course programmée (arrivée non saisie). */
export const annulerCourse = mutation({
  args: { courseId: v.id("courses") },
  handler: async (ctx, { courseId }) => {
    await exigerRole(ctx, [...SAISIE]);
    const c = await courseModifiable(ctx, courseId);
    if (c.statut !== "programmee") throw new ConvexError({ code: "ARRIVEE_DEJA_SAISIE" });
    await ctx.db.patch(courseId, { statut: "annulee" });
    return null;
  },
});

/** Rétablit une course annulée : elle redevient programmée. */
export const retablirCourse = mutation({
  args: { courseId: v.id("courses") },
  handler: async (ctx, { courseId }) => {
    await exigerRole(ctx, [...SAISIE]);
    const c = await ctx.db.get(courseId);
    if (c === null) throw new ConvexError({ code: "COURSE_INCONNUE" });
    if (c.statut !== "annulee") return null;
    await ctx.db.patch(courseId, { statut: "programmee" });
    return null;
  },
});

const lignePartant = v.object({
  chevalId: v.id("chevaux"),
  jockeyId: v.optional(v.id("personnes")),
  dossard: v.optional(v.number()),
  corde: v.optional(v.number()),
  poidsG: v.optional(v.number()),
  nonPartant: v.boolean(),
  motif: v.optional(v.string()),
});

/**
 * Remplace la liste des partants d'une course, tant que l'arrivée n'est pas
 * saisie. Rien n'est écrit si une règle est violée : cheval actif et engagé
 * une seule fois, dossards uniques, jockey licencié actif, motif pour un
 * non-partant, nombre maximal de partants. Entraîneur et propriétaire sont
 * figés au jour de l'engagement.
 */
export const enregistrerPartants = mutation({
  args: { courseId: v.id("courses"), partants: v.array(lignePartant) },
  handler: async (ctx, { courseId, partants }) => {
    await exigerRole(ctx, [...SAISIE]);
    const c = await courseModifiable(ctx, courseId);
    if (c.statut !== "programmee") throw new ConvexError({ code: "ARRIVEE_DEJA_SAISIE" });
    if (partants.length > MAX_PARTANTS) throw new ConvexError({ code: "TROP_DE_PARTANTS", max: MAX_PARTANTS });
    const partantsReels = partants.filter((p) => !p.nonPartant).length;
    if (c.partantsMax !== undefined && partantsReels > c.partantsMax) {
      throw new ConvexError({ code: "COURSE_COMPLETE", partantsMax: c.partantsMax });
    }
    const chevaux = new Set<string>();
    const dossards = new Set<number>();
    const jockeys = new Set<string>();
    const lus = new Map<Id<"chevaux">, Doc<"chevaux">>();
    for (const p of partants) {
      if (chevaux.has(p.chevalId)) throw new ConvexError({ code: "CHEVAL_DEJA_ENGAGE", chevalId: p.chevalId });
      chevaux.add(p.chevalId);
      const cheval = await ctx.db.get(p.chevalId);
      if (cheval === null) throw new ConvexError({ code: "CHEVAL_INCONNU" });
      if (cheval.statut !== "actif") throw new ConvexError({ code: "CHEVAL_RETIRE", cheval: cheval.nom });
      lus.set(p.chevalId, cheval);
      if (p.dossard !== undefined) {
        verifierEntier(p.dossard, "dossard", 1);
        if (dossards.has(p.dossard)) throw new ConvexError({ code: "DOSSARD_EN_DOUBLE", dossard: p.dossard });
        dossards.add(p.dossard);
      }
      if (p.corde !== undefined) verifierEntier(p.corde, "corde", 1);
      if (p.poidsG !== undefined) verifierEntier(p.poidsG, "poidsG", 1);
      if (p.nonPartant && !p.motif?.trim()) throw new ConvexError({ code: "MOTIF_NON_PARTANT_MANQUANT", cheval: cheval.nom });
      if (p.jockeyId !== undefined) {
        if (!p.nonPartant && jockeys.has(p.jockeyId)) throw new ConvexError({ code: "JOCKEY_DEJA_ENGAGE" });
        if (!p.nonPartant) jockeys.add(p.jockeyId);
        if (!(await jockeyActif(ctx, p.jockeyId))) throw new ConvexError({ code: "JOCKEY_SANS_LICENCE_ACTIVE" });
      }
    }

    const existants = await partantsDe(ctx, courseId);
    const parCheval = new Map(existants.map((p) => [p.chevalId, p]));
    for (const p of existants) if (!chevaux.has(p.chevalId)) await ctx.db.delete(p._id);
    for (const p of partants) {
      const cheval = lus.get(p.chevalId)!;
      const ligne = {
        courseId,
        chevalId: p.chevalId,
        jockeyId: p.jockeyId,
        dossard: p.dossard,
        corde: p.corde,
        poidsG: p.poidsG,
        statut: p.nonPartant ? ("non_partant" as const) : ("declare" as const),
        motif: p.nonPartant ? p.motif?.trim() : undefined,
      };
      const existant = parCheval.get(p.chevalId);
      if (existant) {
        // Entraîneur, propriétaire et ancien identifiant restent ceux de l'engagement.
        await ctx.db.patch(existant._id, ligne);
      } else {
        await ctx.db.insert("partants", {
          ...ligne,
          entraineurId: cheval.entraineurId,
          proprietaireId: cheval.proprietaireId,
        });
      }
    }
    return null;
  },
});

// ---------------------------------------------------------------- outils

async function partantsDe(ctx: QueryCtx, courseId: Id<"courses">) {
  return await ctx.db
    .query("partants")
    .withIndex("par_course_cheval", (q) => q.eq("courseId", courseId))
    .take(MAX_PARTANTS);
}

async function jockeyActif(ctx: QueryCtx, personneId: Id<"personnes">): Promise<boolean> {
  const licences = await ctx.db
    .query("licences")
    .withIndex("par_personne", (q) => q.eq("personneId", personneId))
    .take(10);
  return licences.some((l) => (l.type === "jockey" || l.type === "apprenti") && l.statut === "active");
}

/** Un champ facultatif absent du formulaire est effacé, pas conservé. */
function vider<T extends Record<string, unknown>>(champs: T) {
  const facultatifs = ["heureDepart", "piste", "type", "categorie", "conditions", "allocationMillimes", "partantsMax"];
  const tout: Record<string, unknown> = Object.fromEntries(facultatifs.map((k) => [k, undefined]));
  return { ...tout, ...champs } as T;
}

const parNom = (a: { nom: string }, b: { nom: string }) => a.nom.localeCompare(b.nom, "fr");

