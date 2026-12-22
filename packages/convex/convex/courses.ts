import { paginationOptsValidator } from "convex/server";
import { ConvexError, v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import { mutation, query, type MutationCtx } from "./_generated/server";
import { exigerRole } from "./lib/acces";
import { calculerApresCourse } from "./ratings";
import { lireEcart } from "./lib/ecarts";
import { verifierDate, verifierEntier, verifierHeure } from "./lib/formats";
import { piste, statutPartant } from "./schema";

/** Nombre maximal de partants lus pour une course : borne chaque lecture. */
export const MAX_PARTANTS = 40;

// ---------------------------------------------------------------- lectures

/** Réunions entre deux dates locales incluses, paginées. Lecture publique. */
export const reunionsEntre = query({
  args: { debut: v.string(), fin: v.string(), paginationOpts: paginationOptsValidator },
  handler: async (ctx, { debut, fin, paginationOpts }) => {
    verifierDate(debut, "debut");
    verifierDate(fin, "fin");
    return await ctx.db
      .query("reunions")
      .withIndex("par_date", (q) => q.gte("date", debut).lte("date", fin))
      .paginate(paginationOpts);
  },
});

/** Programme d'une réunion : ses courses dans l'ordre des numéros. */
export const programme = query({
  args: { reunionId: v.id("reunions") },
  handler: async (ctx, { reunionId }) => {
    const reunion = await ctx.db.get(reunionId);
    if (reunion === null) return null;
    const hippodrome = await ctx.db.get(reunion.hippodromeId);
    const courses = await ctx.db
      .query("courses")
      .withIndex("par_reunion_numero", (q) => q.eq("reunionId", reunionId))
      .take(30);
    return { reunion, hippodrome, courses };
  },
});

/** Fiche d'une course avec ses partants, chevaux et jockeys. */
export const detail = query({
  args: { courseId: v.id("courses") },
  handler: async (ctx, { courseId }) => {
    const course = await ctx.db.get(courseId);
    if (course === null) return null;
    const partants = await ctx.db
      .query("partants")
      .withIndex("par_course_cheval", (q) => q.eq("courseId", courseId))
      .take(MAX_PARTANTS);
    const lignes = await Promise.all(
      partants.map(async (p) => {
        const cheval = await ctx.db.get(p.chevalId);
        const jockey = p.jockeyId ? await ctx.db.get(p.jockeyId) : null;
        return {
          ...p,
          chevalNom: cheval?.nom ?? null,
          jockeyNom: jockey?.nomAffiche ?? null,
        };
      }),
    );
    lignes.sort(ordreAffichage);
    return { course, partants: lignes };
  },
});

/**
 * Fiche publique d'une course pour la page /races/:id. Accepte l'identifiant
 * Convex ou l'ancien UUID, pour que les liens existants restent valides.
 * Ne renvoie que des données publiques (pas de profils ni de licences).
 */
export const fichePublique = query({
  args: { ref: v.string() },
  handler: async (ctx, { ref }) => {
    const idConvex = ctx.db.normalizeId("courses", ref);
    const course =
      (idConvex ? await ctx.db.get(idConvex) : null) ??
      (await ctx.db
        .query("courses")
        .withIndex("par_ancienId", (q) => q.eq("ancienId", ref))
        .unique());
    if (course === null) return null;
    const reunion = await ctx.db.get(course.reunionId);
    const hippodrome = reunion ? await ctx.db.get(reunion.hippodromeId) : null;
    const partants = await ctx.db
      .query("partants")
      .withIndex("par_course_cheval", (q) => q.eq("courseId", course._id))
      .take(MAX_PARTANTS);
    const lignes = await Promise.all(
      partants.map(async (p) => ({
        dossard: p.dossard ?? null,
        statut: p.statut,
        placeOfficielle: p.placeOfficielle ?? null,
        exAequo: p.exAequo ?? false,
        tempsMs: p.tempsMs ?? null,
        ecartTexte: p.ecartTexte ?? null,
        ecartCentiemesLongueur: p.ecartCentiemesLongueur ?? null,
        chevalNom: (await ctx.db.get(p.chevalId))?.nom ?? null,
        jockeyNom: p.jockeyId ? ((await ctx.db.get(p.jockeyId))?.nomAffiche ?? null) : null,
      })),
    );
    return {
      id: course._id,
      numero: course.numero,
      nom: course.nom,
      statut: course.statut,
      date: reunion?.date ?? null,
      heureDepart: course.heureDepart ?? null,
      distanceM: course.distanceM,
      type: course.type ?? null,
      categorie: course.categorie ?? null,
      conditions: course.conditions ?? null,
      allocationMillimes: course.allocationMillimes ?? null,
      partantsMax: course.partantsMax ?? null,
      hippodrome: hippodrome ? { nom: hippodrome.nom, ville: hippodrome.ville ?? null } : null,
      partants: lignes,
    };
  },
});

/** Classés d'abord par place officielle, puis par dossard. */
function ordreAffichage(a: Doc<"partants">, b: Doc<"partants">): number {
  const pa = a.placeOfficielle ?? Number.MAX_SAFE_INTEGER;
  const pb = b.placeOfficielle ?? Number.MAX_SAFE_INTEGER;
  if (pa !== pb) return pa - pb;
  return (a.dossard ?? 0) - (b.dossard ?? 0);
}

// ---------------------------------------------------------------- écritures

export const creerReunion = mutation({
  args: { hippodromeId: v.id("hippodromes"), date: v.string(), etatTerrain: v.optional(v.string()) },
  handler: async (ctx, args) => {
    await exigerRole(ctx, ["operateur", "administrateur"]);
    return await reunionDuJour(ctx, args.hippodromeId, args.date, args.etatTerrain);
  },
});

/** La réunion d'un hippodrome à une date, créée si elle n'existe pas encore. */
export async function reunionDuJour(
  ctx: MutationCtx,
  hippodromeId: Id<"hippodromes">,
  date: string,
  etatTerrain?: string,
): Promise<Id<"reunions">> {
  verifierDate(date);
  if ((await ctx.db.get(hippodromeId)) === null) throw new ConvexError({ code: "HIPPODROME_INCONNU" });
  const existante = await ctx.db
    .query("reunions")
    .withIndex("par_hippodrome_date", (q) => q.eq("hippodromeId", hippodromeId).eq("date", date))
    .unique();
  if (existante) return existante._id;
  return await ctx.db.insert("reunions", { hippodromeId, date, etatTerrain, statut: "prevue" });
}

export const champsCourse = {
  numero: v.number(),
  nom: v.string(),
  heureDepart: v.optional(v.string()),
  distanceM: v.number(),
  piste: v.optional(piste),
  type: v.optional(v.string()),
  categorie: v.optional(v.string()),
  conditions: v.optional(v.string()),
  allocationMillimes: v.optional(v.number()),
  partantsMax: v.optional(v.number()),
};

export const creerCourse = mutation({
  args: { reunionId: v.id("reunions"), ...champsCourse },
  handler: async (ctx, { reunionId, ...champs }) => {
    await exigerRole(ctx, ["operateur", "administrateur"]);
    const reunion = await ctx.db.get(reunionId);
    if (reunion === null) throw new ConvexError({ code: "REUNION_INCONNUE" });
    await verifierCourse(ctx, reunionId, champs);
    return await ctx.db.insert("courses", { reunionId, date: reunion.date, ...champs, statut: "programmee" });
  },
});

type ChampsCourse = {
  numero: number;
  nom: string;
  heureDepart?: string;
  distanceM: number;
  allocationMillimes?: number;
  partantsMax?: number;
};

/** Règles d'une course : formats, et numéro libre dans la réunion (hors la course elle-même). */
export async function verifierCourse(
  ctx: MutationCtx,
  reunionId: Id<"reunions">,
  c: ChampsCourse,
  courseId?: Id<"courses">,
) {
  if (c.nom.trim() === "") throw new ConvexError({ code: "NOM_MANQUANT" });
  verifierEntier(c.numero, "numero", 1);
  verifierEntier(c.distanceM, "distanceM", 100);
  if (c.heureDepart !== undefined) verifierHeure(c.heureDepart);
  if (c.allocationMillimes !== undefined) verifierEntier(c.allocationMillimes, "allocationMillimes");
  if (c.partantsMax !== undefined) verifierEntier(c.partantsMax, "partantsMax", 1);
  const doublon = await ctx.db
    .query("courses")
    .withIndex("par_reunion_numero", (q) => q.eq("reunionId", reunionId).eq("numero", c.numero))
    .unique();
  if (doublon && doublon._id !== courseId) throw new ConvexError({ code: "NUMERO_DEJA_PRIS", numero: c.numero });
}

export const ajouterPartant = mutation({
  args: {
    courseId: v.id("courses"),
    chevalId: v.id("chevaux"),
    dossard: v.optional(v.number()),
    corde: v.optional(v.number()),
    jockeyId: v.optional(v.id("personnes")),
    poidsG: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    await exigerRole(ctx, ["operateur", "administrateur"]);
    const course = await courseModifiable(ctx, args.courseId);
    const cheval = await ctx.db.get(args.chevalId);
    if (cheval === null) throw new ConvexError({ code: "CHEVAL_INCONNU" });
    if (args.poidsG !== undefined) verifierEntier(args.poidsG, "poidsG", 1);
    const doublon = await ctx.db
      .query("partants")
      .withIndex("par_course_cheval", (q) => q.eq("courseId", args.courseId).eq("chevalId", args.chevalId))
      .unique();
    if (doublon) throw new ConvexError({ code: "CHEVAL_DEJA_ENGAGE" });
    const engages = await ctx.db
      .query("partants")
      .withIndex("par_course_cheval", (q) => q.eq("courseId", args.courseId))
      .take(MAX_PARTANTS);
    if (course.partantsMax !== undefined && engages.length >= course.partantsMax) {
      throw new ConvexError({ code: "COURSE_COMPLETE", partantsMax: course.partantsMax });
    }
    // Entraîneur et propriétaire sont figés au jour de l'engagement.
    return await ctx.db.insert("partants", {
      ...args,
      entraineurId: cheval.entraineurId,
      proprietaireId: cheval.proprietaireId,
      statut: "declare",
    });
  },
});

const ligneArrivee = v.object({
  partantId: v.id("partants"),
  statut: statutPartant,
  placeArrivee: v.optional(v.number()),
  tempsMs: v.optional(v.number()),
  ecartTexte: v.optional(v.string()),
  ecartCentiemesLongueur: v.optional(v.number()),
  motif: v.optional(v.string()),
});

/**
 * Écart au cheval classé juste avant, en centièmes de longueur, lu dans le
 * texte saisi (« 1 L ½ », « courte tête »). Un texte illisible est refusé :
 * il servirait au calcul des valeurs. « Loin » est accepté, sans mesure.
 */
function ecartMesure(l: { ecartTexte?: string; ecartCentiemesLongueur?: number }): number | undefined {
  if (l.ecartTexte === undefined || l.ecartTexte.trim() === "") {
    if (l.ecartCentiemesLongueur !== undefined) verifierEntier(l.ecartCentiemesLongueur, "ecartCentiemesLongueur");
    return l.ecartCentiemesLongueur;
  }
  const lu = lireEcart(l.ecartTexte);
  if (lu === "illisible") throw new ConvexError({ code: "ECART_ILLISIBLE", texte: l.ecartTexte });
  return lu === "non_mesure" ? undefined : lu.centiemes;
}

/**
 * Enregistre l'arrivée d'une course, tous partants à la fois. Les places
 * doivent former un classement cohérent : 1, 2, 3… avec ex æquo possibles
 * (1, 1, 3). Un non-partant n'a pas de place. Rien n'est écrit si une règle
 * est violée.
 */
export const enregistrerArrivee = mutation({
  args: { courseId: v.id("courses"), lignes: v.array(ligneArrivee) },
  handler: async (ctx, { courseId, lignes }) => {
    const profil = await exigerRole(ctx, ["operateur", "administrateur"]);
    await courseModifiable(ctx, courseId);
    const partants = await ctx.db
      .query("partants")
      .withIndex("par_course_cheval", (q) => q.eq("courseId", courseId))
      .take(MAX_PARTANTS);
    const ids = new Set(partants.map((p) => p._id));
    if (lignes.length !== partants.length || lignes.some((l) => !ids.has(l.partantId))) {
      throw new ConvexError({ code: "ARRIVEE_INCOMPLETE", attendus: partants.length, recus: lignes.length });
    }
    const places = verifierClassement(lignes);
    for (const l of lignes) {
      if (l.tempsMs !== undefined) verifierEntier(l.tempsMs, "tempsMs");
      await ctx.db.patch(l.partantId, {
        statut: l.statut,
        placeArrivee: l.placeArrivee,
        exAequo: l.placeArrivee !== undefined && (places.get(l.placeArrivee) ?? 0) > 1,
        placeOfficielle: l.statut === "couru" ? l.placeArrivee : undefined,
        tempsMs: l.tempsMs,
        ecartTexte: l.ecartTexte,
        ecartCentiemesLongueur: ecartMesure(l),
        motif: l.motif,
      });
    }
    await ctx.db.patch(courseId, { statut: "declaree" });
    const apres = await Promise.all(lignes.map((l) => ctx.db.get(l.partantId)));
    await ctx.db.insert("decisionsResultat", {
      courseId,
      type: "arrivee",
      avant: partants.some((p) => p.statut !== "declare") ? partants.map(instantane) : undefined,
      apres: apres.filter((p): p is Doc<"partants"> => p !== null).map(instantane),
      auteurProfilId: profil._id,
      le: Date.now(),
    });
  },
});

/** Contrôle le classement et renvoie le nombre de chevaux par place. */
export function verifierClassement(
  lignes: { statut: Doc<"partants">["statut"]; placeArrivee?: number }[],
): Map<number, number> {
  const places = new Map<number, number>();
  for (const l of lignes) {
    const doitAvoirPlace = l.statut === "couru" || l.statut === "disqualifie";
    if (l.statut === "declare") throw new ConvexError({ code: "STATUT_DECLARE_INTERDIT" });
    if (doitAvoirPlace !== (l.placeArrivee !== undefined)) {
      throw new ConvexError({ code: "PLACE_INCOHERENTE", statut: l.statut });
    }
    if (l.placeArrivee !== undefined) {
      verifierEntier(l.placeArrivee, "placeArrivee", 1);
      places.set(l.placeArrivee, (places.get(l.placeArrivee) ?? 0) + 1);
    }
  }
  // Une place p occupée par k chevaux fait sauter les k - 1 places suivantes.
  let attendue = 1;
  for (const p of [...places.keys()].sort((a, b) => a - b)) {
    if (p !== attendue) throw new ConvexError({ code: "CLASSEMENT_TROUE", attendue, recue: p });
    attendue = p + (places.get(p) ?? 1);
  }
  return places;
}

/** Rend le résultat officiel et le trace. Ensuite, seule une correction peut le changer. */
export const officialiser = mutation({
  args: { courseId: v.id("courses") },
  handler: async (ctx, { courseId }) => {
    const profil = await exigerRole(ctx, ["operateur", "administrateur"]);
    const course = await ctx.db.get(courseId);
    if (course === null) throw new ConvexError({ code: "COURSE_INCONNUE" });
    if (course.statut === "officielle") return;
    if (course.statut !== "declaree") throw new ConvexError({ code: "ARRIVEE_NON_SAISIE" });
    const partants = await ctx.db
      .query("partants")
      .withIndex("par_course_cheval", (q) => q.eq("courseId", courseId))
      .take(MAX_PARTANTS);
    const le = Date.now();
    await ctx.db.insert("decisionsResultat", {
      courseId,
      type: "officialisation",
      apres: partants.map(instantane),
      auteurProfilId: profil._id,
      le,
    });
    await ctx.db.patch(courseId, { statut: "officielle", officialiseeLe: le });
    await calculerApresCourse(ctx, { ...course, statut: "officielle" }, profil._id);
  },
});

/** Correction d'un résultat officiel (réclamation, erreur de saisie), réservée à l'administrateur. */
export const corrigerResultat = mutation({
  args: { courseId: v.id("courses"), lignes: v.array(ligneArrivee), motif: v.string() },
  handler: async (ctx, { courseId, lignes, motif }) => {
    const profil = await exigerRole(ctx, ["administrateur"]);
    const course = await ctx.db.get(courseId);
    if (course?.statut !== "officielle") throw new ConvexError({ code: "COURSE_NON_OFFICIELLE" });
    motif = motif.trim();
    if (motif.length < 5) throw new ConvexError({ code: "MOTIF_CORRECTION_MANQUANT" });
    const partants = await ctx.db
      .query("partants")
      .withIndex("par_course_cheval", (q) => q.eq("courseId", courseId))
      .take(MAX_PARTANTS);
    const ids = new Set(partants.map((p) => p._id));
    if (lignes.length !== partants.length || lignes.some((l) => !ids.has(l.partantId))) {
      throw new ConvexError({ code: "ARRIVEE_INCOMPLETE" });
    }
    const places = verifierClassement(lignes);
    for (const l of lignes) {
      await ctx.db.patch(l.partantId, {
        statut: l.statut,
        placeArrivee: l.placeArrivee,
        exAequo: l.placeArrivee !== undefined && (places.get(l.placeArrivee) ?? 0) > 1,
        placeOfficielle: l.statut === "couru" ? l.placeArrivee : undefined,
        tempsMs: l.tempsMs,
        ecartTexte: l.ecartTexte,
        ecartCentiemesLongueur: ecartMesure(l),
        motif: l.motif,
      });
    }
    const apres = await Promise.all(lignes.map((l) => ctx.db.get(l.partantId)));
    await ctx.db.insert("decisionsResultat", {
      courseId,
      type: "correction",
      avant: partants.map(instantane),
      apres: apres.filter((p): p is Doc<"partants"> => p !== null).map(instantane),
      motif,
      auteurProfilId: profil._id,
      le: Date.now(),
    });
    await calculerApresCourse(ctx, course, profil._id);
  },
});

export function instantane(p: Doc<"partants">) {
  return { partantId: p._id, statut: p.statut, placeArrivee: p.placeArrivee, placeOfficielle: p.placeOfficielle };
}

export async function courseModifiable(ctx: MutationCtx, courseId: Id<"courses">): Promise<Doc<"courses">> {
  const course = await ctx.db.get(courseId);
  if (course === null) throw new ConvexError({ code: "COURSE_INCONNUE" });
  if (course.statut === "officielle" || course.statut === "annulee") {
    throw new ConvexError({ code: "COURSE_VERROUILLEE", statut: course.statut });
  }
  return course;
}
