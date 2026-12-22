import { paginationOptsValidator } from "convex/server";
import { v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import { query, type QueryCtx } from "./_generated/server";
import { MAX_PARTANTS } from "./courses";
import { verifierDate } from "./lib/formats";

/**
 * Lectures des pages publiques (étape M3). Sans compte, et sans aucune donnée
 * personnelle : pas de licence complète, de coordonnées ni de compte. Un
 * résultat n'apparaît qu'une fois la course officialisée.
 */

/** Plafond des comptages de l'accueil : au-delà, la page affiche « N+ ». */
export const PLAFOND = 5000;
/** Courses lues au plus pour une fiche de cheval ou de licencié. */
const MAX_HISTORIQUE = 200;
/** Lignes affichées au plus dans une fiche. */
const MAX_AFFICHE = 30;

export const filtreListe = v.union(
  v.literal("toutes"),
  v.literal("a-venir"),
  v.literal("terminees"),
  v.literal("annulees"),
);

// ---------------------------------------------------------------- outils

type Courses = Doc<"courses">;

/** Une course telle que l'affichent la liste et l'accueil. */
async function ligneCourse(ctx: QueryCtx, c: Courses) {
  const reunion = await ctx.db.get(c.reunionId);
  const hippodrome = reunion ? await ctx.db.get(reunion.hippodromeId) : null;
  const partants = await ctx.db
    .query("partants")
    .withIndex("par_course_cheval", (q) => q.eq("courseId", c._id))
    .take(MAX_PARTANTS);
  const gagnants =
    c.statut === "officielle"
      ? await Promise.all(
          partants.filter((p) => p.placeOfficielle === 1).map(async (p) => (await ctx.db.get(p.chevalId))?.nom ?? null),
        )
      : [];
  return {
    id: c._id as string,
    numero: c.numero,
    nom: c.nom,
    date: c.date ?? reunion?.date ?? null,
    heureDepart: c.heureDepart ?? null,
    statut: c.statut,
    distanceM: c.distanceM,
    hippodrome: hippodrome?.nom ?? null,
    partants: partants.filter((p) => p.statut !== "non_partant").length,
    gagnant: gagnants.filter((g): g is string => g !== null).join(", ") || null,
  };
}

/** Accepte l'identifiant Convex ou l'ancien identifiant, pour garder les vieux liens. */
async function chevalPar(ctx: QueryCtx, ref: string) {
  const id = ctx.db.normalizeId("chevaux", ref);
  return (
    (id ? await ctx.db.get(id) : null) ??
    (await ctx.db
      .query("chevaux")
      .withIndex("par_ancienId", (q) => q.eq("ancienId", ref))
      .unique())
  );
}

const TYPES_PUBLICS = {
  jockey: ["jockey", "apprenti"] as const,
  entraineur: ["entraineur"] as const,
};
type RolePublic = keyof typeof TYPES_PUBLICS;

/** La licence publique (jockey ou entraîneur) d'une personne, s'il y en a une. */
async function licenceDe(ctx: QueryCtx, personneId: Id<"personnes"> | undefined, role: RolePublic) {
  if (personneId === undefined) return null;
  const licences = await ctx.db
    .query("licences")
    .withIndex("par_personne", (q) => q.eq("personneId", personneId))
    .take(10);
  const types: readonly string[] = TYPES_PUBLICS[role];
  return licences.find((l) => types.includes(l.type) && l.statut === "active") ?? licences.find((l) => types.includes(l.type)) ?? null;
}

/** Nom affiché d'une personne et lien vers sa fiche publique, s'il y en a une. */
async function personnePublique(ctx: QueryCtx, personneId: Id<"personnes"> | undefined, role: RolePublic | null) {
  if (personneId === undefined) return null;
  const personne = await ctx.db.get(personneId);
  if (personne === null) return null;
  const licence = role ? await licenceDe(ctx, personneId, role) : null;
  return { nom: personne.nomAffiche, licenceId: (licence?._id as string | undefined) ?? null };
}

/** Une participation, vue depuis la fiche d'un cheval ou d'un licencié. */
async function participation(ctx: QueryCtx, p: Doc<"partants">) {
  const course = await ctx.db.get(p.courseId);
  if (course === null || course.statut === "annulee") return null;
  const reunion = await ctx.db.get(course.reunionId);
  const hippodrome = reunion ? await ctx.db.get(reunion.hippodromeId) : null;
  const officielle = course.statut === "officielle";
  return {
    courseId: course._id as string,
    course: course.nom,
    date: course.date ?? reunion?.date ?? null,
    hippodrome: hippodrome?.nom ?? null,
    distanceM: course.distanceM,
    statutCourse: course.statut,
    chevalId: p.chevalId as string,
    cheval: (await ctx.db.get(p.chevalId))?.nom ?? null,
    jockey: await personnePublique(ctx, p.jockeyId, "jockey"),
    /** Seulement une fois la course officielle. */
    place: officielle ? (p.placeOfficielle ?? null) : null,
    exAequo: officielle ? (p.exAequo ?? false) : false,
    issue: officielle ? p.statut : p.statut === "non_partant" ? "non_partant" : null,
    /** Valeur course (centièmes de kilo), une fois la course officielle. */
    valeurCourse: officielle ? (p.valeurCourseCentiemes ?? null) : null,
  };
}

type Participation = NonNullable<Awaited<ReturnType<typeof participation>>>;

/** Les plus récentes d'abord ; bilan calculé sur les courses officielles seulement. */
function historique(lignes: (Participation | null)[]) {
  const valides = lignes.filter((l): l is Participation => l !== null);
  valides.sort((a, b) => (b.date ?? "").localeCompare(a.date ?? ""));
  const courues = valides.filter((l) => l.statutCourse === "officielle" && l.issue !== "non_partant");
  return {
    bilan: {
      courses: courues.length,
      victoires: courues.filter((l) => l.place === 1).length,
      places: courues.filter((l) => l.place !== null && l.place <= 3).length,
    },
    courses: valides.slice(0, MAX_AFFICHE),
  };
}

async function compterJusqua<T>(source: AsyncIterable<T>, garder: (x: T) => boolean = () => true) {
  let n = 0;
  for await (const x of source) {
    if (garder(x) && ++n >= PLAFOND) break;
  }
  return n;
}

// ---------------------------------------------------------------- courses

/** Liste paginée des courses, la plus récente d'abord (« à venir » : la plus proche d'abord). */
export const listeCourses = query({
  args: { filtre: filtreListe, aujourdhui: v.string(), paginationOpts: paginationOptsValidator },
  handler: async (ctx, { filtre, aujourdhui, paginationOpts }) => {
    verifierDate(aujourdhui, "aujourdhui");
    const opts = { ...paginationOpts, numItems: Math.min(Math.max(paginationOpts.numItems, 1), 50) };
    const base = ctx.db.query("courses");
    const page =
      filtre === "a-venir"
        ? await base
            .withIndex("par_statut_date", (q) => q.eq("statut", "programmee").gte("date", aujourdhui))
            .order("asc")
            .paginate(opts)
        : filtre === "terminees"
          ? await base.withIndex("par_statut_date", (q) => q.eq("statut", "officielle")).order("desc").paginate(opts)
          : filtre === "annulees"
            ? await base.withIndex("par_statut_date", (q) => q.eq("statut", "annulee")).order("desc").paginate(opts)
            : await base.withIndex("par_date").order("desc").paginate(opts);
    return { ...page, page: await Promise.all(page.page.map((c) => ligneCourse(ctx, c))) };
  },
});

/** Accueil : prochaines courses, derniers résultats et chiffres calculés sur la base. */
export const accueil = query({
  args: { aujourdhui: v.string() },
  handler: async (ctx, { aujourdhui }) => {
    verifierDate(aujourdhui, "aujourdhui");
    const annee = Number(aujourdhui.slice(0, 4));
    const aVenir = await ctx.db
      .query("courses")
      .withIndex("par_statut_date", (q) => q.eq("statut", "programmee").gte("date", aujourdhui))
      .order("asc")
      .take(5);
    const resultats = await ctx.db
      .query("courses")
      .withIndex("par_statut_date", (q) => q.eq("statut", "officielle"))
      .order("desc")
      .take(5);

    const duJour = await ctx.db
      .query("courses")
      .withIndex("par_date", (q) => q.eq("date", aujourdhui))
      .take(200);
    const coursesAVenir = await compterJusqua(
      ctx.db.query("courses").withIndex("par_statut_date", (q) => q.eq("statut", "programmee").gte("date", aujourdhui)),
    );
    let jockeysActifs = 0;
    for (const type of ["jockey", "apprenti"] as const) {
      jockeysActifs += await compterJusqua(
        ctx.db.query("licences").withIndex("par_type_statut", (q) => q.eq("type", type).eq("statut", "active")),
      );
    }
    const chevauxActifs = await compterJusqua(ctx.db.query("chevaux"), (c) => c.statut === "actif");

    let dotations = 0;
    let dotationsConnues = false;
    let lues = 0;
    for await (const c of ctx.db
      .query("courses")
      .withIndex("par_date", (q) => q.gte("date", `${annee}-01-01`).lte("date", `${annee}-12-31`))) {
      if (++lues > PLAFOND) break;
      if (c.statut !== "annulee" && c.allocationMillimes !== undefined) {
        dotations += c.allocationMillimes;
        dotationsConnues = true;
      }
    }

    return {
      aVenir: await Promise.all(aVenir.map((c) => ligneCourse(ctx, c))),
      resultats: await Promise.all(resultats.map((c) => ligneCourse(ctx, c))),
      chiffres: {
        jourTunis: aujourdhui,
        coursesDuJour: duJour.filter((c) => c.statut !== "annulee").length,
        coursesAVenir,
        jockeysActifs,
        chevauxActifs,
        annee,
        dotationsAnneeMillimes: dotationsConnues ? dotations : null,
        plafond: PLAFOND,
      },
    };
  },
});

// ---------------------------------------------------------------- fiches

/** Fiche publique d'un cheval : identité, entourage et courses. */
/**
 * Valeur handicap publiée (approuvée), en centièmes de kilo, avec les valeurs
 * course qui la fondent. Publiée dès son calcul à l'officialisation (décision
 * de Fafa du 22/12/2026) ; barème France Galop, à valider par le club.
 */
async function ratingPublic(ctx: QueryCtx, id: Id<"ratings"> | undefined) {
  if (id === undefined) return null;
  const r = await ctx.db.get(id);
  if (r === null || r.statut !== "approuve") return null;
  return { valeurCentiemes: r.valeurCentiemes, dateEffet: r.dateEffet };
}

export const cheval = query({
  args: { ref: v.string() },
  handler: async (ctx, { ref }) => {
    const c = await chevalPar(ctx, ref);
    if (c === null) return null;
    const partants = await ctx.db
      .query("partants")
      .withIndex("par_cheval", (q) => q.eq("chevalId", c._id))
      .order("desc")
      .take(MAX_HISTORIQUE);
    return {
      id: c._id as string,
      nom: c.nom,
      sexe: c.sexe ?? null,
      robe: c.robe ?? null,
      race: c.race ?? null,
      dateNaissance: c.dateNaissance ?? null,
      paysNaissance: c.paysNaissance ?? null,
      pere: c.pere ?? null,
      mere: c.mere ?? null,
      actif: c.statut === "actif",
      proprietaire: await personnePublique(ctx, c.proprietaireId, null),
      entraineur: await personnePublique(ctx, c.entraineurId, "entraineur"),
      rating: await ratingPublic(ctx, c.ratingCourantId),
      ...historique(await Promise.all(partants.map((p) => participation(ctx, p)))),
    };
  },
});

/** Fiche publique d'un jockey ou d'un entraîneur, par sa licence. */
export const licencie = query({
  args: { ref: v.string(), role: v.union(v.literal("jockey"), v.literal("entraineur")) },
  handler: async (ctx, { ref, role }) => {
    const id = ctx.db.normalizeId("licences", ref);
    const licence =
      (id ? await ctx.db.get(id) : null) ??
      (await ctx.db
        .query("licences")
        .withIndex("par_ancienId", (q) => q.eq("ancienId", `${role}:${ref}`))
        .unique());
    const types: readonly string[] = TYPES_PUBLICS[role];
    if (licence === null || !types.includes(licence.type)) return null;
    const personne = await ctx.db.get(licence.personneId);
    if (personne === null) return null;

    const partants =
      role === "jockey"
        ? await ctx.db
            .query("partants")
            .withIndex("par_jockey", (q) => q.eq("jockeyId", personne._id))
            .order("desc")
            .take(MAX_HISTORIQUE)
        : await ctx.db
            .query("partants")
            .withIndex("par_entraineur", (q) => q.eq("entraineurId", personne._id))
            .order("desc")
            .take(MAX_HISTORIQUE);
    const chevaux =
      role === "entraineur"
        ? (
            await ctx.db
              .query("chevaux")
              .withIndex("par_entraineur", (q) => q.eq("entraineurId", personne._id))
              .take(100)
          )
            .filter((c) => c.statut === "actif")
            .map((c) => ({ id: c._id as string, nom: c.nom }))
        : [];
    return {
      id: licence._id as string,
      role,
      type: licence.type,
      nom: personne.nomAffiche,
      nationalite: personne.nationalite ?? null,
      licenceActive: licence.statut === "active",
      saison: licence.saison ?? null,
      chevaux,
      ...historique(await Promise.all(partants.map((p) => participation(ctx, p)))),
    };
  },
});

// ---------------------------------------------------------------- plan du site

/** Adresses publiques à proposer aux moteurs de recherche. */
export const planDuSite = query({
  args: {},
  handler: async (ctx) => {
    const MAX = 2000;
    const courses = (await ctx.db.query("courses").withIndex("par_date").order("desc").take(MAX))
      .filter((c) => c.statut !== "annulee")
      .map((c) => ({ id: c._id as string, modifie: c.date ?? null }));
    const chevaux = (await ctx.db.query("chevaux").take(MAX))
      .filter((c) => c.statut === "actif")
      .map((c) => ({ id: c._id as string, modifie: null }));
    const licencies = async (types: readonly ("jockey" | "apprenti" | "entraineur")[]) => {
      const ids: { id: string; modifie: null }[] = [];
      for (const type of types) {
        const l = await ctx.db
          .query("licences")
          .withIndex("par_type_statut", (q) => q.eq("type", type).eq("statut", "active"))
          .take(MAX);
        ids.push(...l.map((x) => ({ id: x._id as string, modifie: null })));
      }
      return ids;
    };
    return {
      courses,
      chevaux,
      jockeys: await licencies(TYPES_PUBLICS.jockey),
      entraineurs: await licencies(TYPES_PUBLICS.entraineur),
    };
  },
});
