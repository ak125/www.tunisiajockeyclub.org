import { v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import { internalMutation, type MutationCtx } from "./_generated/server";
import { decimalVersEntier, heureCourte, normaliserNom, verifierClassementSansErreur } from "./lib/import";

/**
 * Import de l'ancienne base (sauvegarde Supabase du 18/12/2026 ou PostgreSQL)
 * vers le nouveau modèle. Fonctions internes : appelables seulement avec une
 * clé du déploiement (`npx convex run`), par scripts/importer-sauvegarde.mjs.
 *
 * Chaque lot est rejouable : une ligne déjà importée (même ancienId) est mise
 * à jour, jamais dupliquée. Les lignes inconvertibles sont rejetées avec leur
 * motif, sans bloquer le reste du lot.
 */

type Rejet = { ancienId: string; motif: string };
type Bilan = { crees: number; misAJour: number; rejets: Rejet[] };

const nouveauBilan = (): Bilan => ({ crees: 0, misAJour: 0, rejets: [] });

const lot = { lignes: v.array(v.any()) };

export const hippodromes = internalMutation({
  args: lot,
  handler: async (ctx, { lignes }) => {
    const bilan = nouveauBilan();
    for (const r of lignes) {
      if (!r.id || !r.name || !r.code) {
        bilan.rejets.push({ ancienId: String(r.id), motif: "nom ou code manquant" });
        continue;
      }
      const doc = {
        nom: String(r.name),
        code: String(r.code),
        ville: r.location ? String(r.location) : undefined,
        pistes: [],
        ancienId: String(r.id),
      };
      await upsert(ctx, "hippodromes", await parAncienId(ctx, "hippodromes", doc.ancienId), doc, bilan);
    }
    return bilan;
  },
});

/**
 * Personnes et licences. Le script joint chaque jockey, entraîneur et
 * propriétaire à son compte pour n'envoyer que prénom et nom : ni e-mail ni
 * mot de passe ne passent dans Convex.
 */
export const personnes = internalMutation({
  args: {
    lignes: v.array(
      v.object({
        role: v.union(v.literal("jockey"), v.literal("entraineur"), v.literal("proprietaire")),
        ancienId: v.string(),
        ancienUserId: v.optional(v.string()),
        prenom: v.optional(v.string()),
        nom: v.optional(v.string()),
        ecurie: v.optional(v.string()),
        numeroLicence: v.optional(v.string()),
        couleurs: v.optional(v.string()),
        actif: v.boolean(),
      }),
    ),
  },
  handler: async (ctx, { lignes }) => {
    const bilan = nouveauBilan();
    for (const r of lignes) {
      const nomAffiche = [r.prenom, r.nom].filter(Boolean).join(" ") || r.ecurie;
      if (!nomAffiche) {
        bilan.rejets.push({ ancienId: r.ancienId, motif: "ni nom ni écurie" });
        continue;
      }
      const ancienneLicence = await parAncienId(ctx, "licences", `${r.role}:${r.ancienId}`);
      let personneId = ancienneLicence?.personneId;
      if (personneId === undefined && r.ancienUserId !== undefined) {
        personneId = (
          await ctx.db
            .query("personnes")
            .withIndex("par_ancienUserId", (q) => q.eq("ancienUserId", r.ancienUserId))
            .unique()
        )?._id;
      }
      const personne = {
        type: r.prenom || r.nom ? ("personne" as const) : ("ecurie" as const),
        prenom: r.prenom,
        nom: r.nom ?? r.ecurie ?? nomAffiche,
        nomAffiche,
        ancienUserId: r.ancienUserId,
      };
      if (personneId === undefined) personneId = await ctx.db.insert("personnes", personne);
      else await ctx.db.patch(personneId, personne);

      const licence = {
        personneId,
        type: r.role,
        numero: r.numeroLicence ?? `ANCIEN-${r.role}-${r.ancienId.slice(0, 8)}`,
        statut: r.actif ? ("active" as const) : ("expiree" as const),
        couleurs: r.couleurs,
        ancienId: `${r.role}:${r.ancienId}`,
      };
      await upsert(ctx, "licences", ancienneLicence, licence, bilan);
    }
    return bilan;
  },
});

const SEXES: Record<string, Doc<"chevaux">["sexe"]> = { stallion: "male", mare: "femelle", gelding: "hongre" };

export const chevaux = internalMutation({
  args: lot,
  handler: async (ctx, { lignes }) => {
    const bilan = nouveauBilan();
    for (const r of lignes) {
      if (!r.id || !r.name || !r.registration_number) {
        bilan.rejets.push({ ancienId: String(r.id), motif: "nom ou immatriculation manquant" });
        continue;
      }
      const doc = {
        nom: String(r.name),
        nomNormalise: normaliserNom(String(r.name)),
        immatriculation: String(r.registration_number),
        dateNaissance: r.date_of_birth ? String(r.date_of_birth).slice(0, 10) : undefined,
        sexe: r.sex ? SEXES[String(r.sex)] : undefined,
        robe: r.color ? String(r.color) : undefined,
        race: r.breed ? String(r.breed) : undefined,
        pere: r.sire_name ? String(r.sire_name) : undefined,
        mere: r.dam_name ? String(r.dam_name) : undefined,
        proprietaireId: await personneDeLicence(ctx, "proprietaire", r.owner_id),
        entraineurId: await personneDeLicence(ctx, "entraineur", r.trainer_id),
        statut: r.is_active === false ? ("retire" as const) : ("actif" as const),
        ancienId: String(r.id),
      };
      if (r.sex && doc.sexe === undefined) bilan.rejets.push({ ancienId: doc.ancienId, motif: `sexe inconnu « ${r.sex} », laissé vide` });
      const existant = await parAncienId(ctx, "chevaux", doc.ancienId);
      const chevalId = await upsert(ctx, "chevaux", existant, doc, bilan);

      // Ancien rating courant : repris comme valeur enregistrée, à approuver.
      // Sa provenance n'est pas connue, il ne devient donc pas rating courant.
      const valeur = decimalVersEntier(r.current_rating, 2);
      if (valeur !== null) {
        const ancienRating = `rating:${doc.ancienId}`;
        const r0 = await parAncienId(ctx, "ratings", ancienRating);
        const rating = {
          chevalId,
          valeurCentiemes: valeur,
          statut: r0?.statut ?? ("enregistre" as const),
          dateEffet: String(r.updated_at ?? r.created_at ?? "1970-01-01").slice(0, 10),
          entrees: { source: "ancienne base, champ current_rating" },
          ancienId: ancienRating,
        };
        if (r0) await ctx.db.patch(r0._id, rating);
        else await ctx.db.insert("ratings", rating);
      }
    }
    return bilan;
  },
});

const STATUTS_COURSE: Record<string, Doc<"courses">["statut"]> = {
  scheduled: "programmee",
  finished: "declaree",
  cancelled: "annulee",
};

/** Courses de l'ancienne base. Les réunions sont créées par hippodrome et date. */
export const courses = internalMutation({
  args: lot,
  handler: async (ctx, { lignes }) => {
    const bilan = nouveauBilan();
    for (const r of lignes) {
      const ancienId = String(r.id);
      const hippodrome = r.racecourse_id ? await parAncienId(ctx, "hippodromes", String(r.racecourse_id)) : null;
      const date = r.race_date ? String(r.race_date).slice(0, 10) : null;
      const distanceM = decimalVersEntier(r.distance_meters, 0);
      const numero = decimalVersEntier(r.race_number, 0);
      if (!hippodrome || !date || !distanceM || !numero) {
        bilan.rejets.push({ ancienId, motif: "hippodrome, date, numéro ou distance manquant" });
        continue;
      }
      const reunion = await ctx.db
        .query("reunions")
        .withIndex("par_hippodrome_date", (q) => q.eq("hippodromeId", hippodrome._id).eq("date", date))
        .unique();
      const reunionId = reunion?._id ?? (await ctx.db.insert("reunions", { hippodromeId: hippodrome._id, date, statut: "prevue" }));
      const statut = STATUTS_COURSE[String(r.status)];
      if (statut === undefined) bilan.rejets.push({ ancienId, motif: `statut inconnu « ${r.status} », mis à programmée` });
      const doc = {
        reunionId,
        date,
        numero,
        nom: String(r.name ?? `Course ${numero}`),
        heureDepart: heureCourte(r.race_time) ?? undefined,
        distanceM,
        piste: r.race_type === "flat" ? ("plat" as const) : undefined,
        type: r.race_type ? String(r.race_type) : undefined,
        categorie: r.race_class ? String(r.race_class) : undefined,
        conditions: r.conditions ? String(r.conditions) : undefined,
        allocationMillimes: decimalVersEntier(r.prize_money, 3) ?? undefined,
        partantsMax: decimalVersEntier(r.max_runners, 0) ?? undefined,
        statut: statut ?? ("programmee" as const),
        ancienId,
      };
      const existante = await parAncienId(ctx, "courses", ancienId);
      const doublon = await ctx.db
        .query("courses")
        .withIndex("par_reunion_numero", (q) => q.eq("reunionId", reunionId).eq("numero", numero))
        .unique();
      if (doublon && doublon._id !== existante?._id) {
        bilan.rejets.push({ ancienId, motif: `numéro ${numero} déjà pris dans la réunion du ${date}` });
        continue;
      }
      await upsert(ctx, "courses", existante, doc, bilan);
    }
    return bilan;
  },
});

/** Engagements de l'ancienne base (race_entries). Les cotes ne sont pas reprises. */
export const engagements = internalMutation({
  args: lot,
  handler: async (ctx, { lignes }) => {
    const bilan = nouveauBilan();
    for (const r of lignes) {
      const ancienId = String(r.id);
      const cible = await coursEtCheval(ctx, r);
      if (!cible) {
        bilan.rejets.push({ ancienId, motif: "course ou cheval introuvable" });
        continue;
      }
      const doc = {
        ...cible,
        dossard: decimalVersEntier(r.cloth_number, 0) ?? undefined,
        corde: decimalVersEntier(r.draw_position, 0) ?? undefined,
        jockeyId: await personneDeLicence(ctx, "jockey", r.jockey_id),
        entraineurId: await personneDeLicence(ctx, "entraineur", r.trainer_id),
        proprietaireId: await personneDeLicence(ctx, "proprietaire", r.owner_id),
        poidsG: decimalVersEntier(r.weight_carried_kg, 3) ?? undefined,
        statut: r.scratched ? ("non_partant" as const) : ("declare" as const),
        motif: r.scratched_reason ? String(r.scratched_reason) : undefined,
        ancienEngagementId: ancienId,
      };
      const existant =
        (await ctx.db
          .query("partants")
          .withIndex("par_ancienEngagementId", (q) => q.eq("ancienEngagementId", ancienId))
          .unique()) ?? (await partantDe(ctx, cible));
      await upsert(ctx, "partants", existant, doc, bilan);
    }
    return bilan;
  },
});

/**
 * Résultats de l'ancienne base (race_results), fusionnés dans les partants.
 * Un résultat sans engagement crée le partant. Les places sont contrôlées par
 * course : un classement incohérent est signalé, pas corrigé.
 */
export const resultats = internalMutation({
  args: lot,
  handler: async (ctx, { lignes }) => {
    const bilan = nouveauBilan();
    const parCourse = new Map<Id<"courses">, { statut: Doc<"partants">["statut"]; placeArrivee?: number }[]>();
    for (const r of lignes) {
      const ancienId = String(r.id);
      const cible = await coursEtCheval(ctx, r);
      const place = decimalVersEntier(r.position, 0);
      if (!cible || place === null || place < 1) {
        bilan.rejets.push({ ancienId, motif: "course, cheval ou place introuvable" });
        continue;
      }
      const statut = r.disqualified ? ("disqualifie" as const) : ("couru" as const);
      const doc = {
        ...cible,
        statut,
        placeArrivee: place,
        placeOfficielle: statut === "couru" ? place : undefined,
        tempsMs: decimalVersEntier(r.time_seconds, 3) ?? undefined,
        // lengths_behind n'est pas repris : sa référence (gagnant ou cheval
        // précédent) est inconnue et les valeurs de la sauvegarde sont
        // incohérentes (un 6e à 1 L derrière un 5e à 6 L). docs/RATINGS.md.
        motif: r.disqualification_reason ? String(r.disqualification_reason) : undefined,
        jockeyId: (await personneDeLicence(ctx, "jockey", r.jockey_id)) ?? undefined,
        ancienResultatId: ancienId,
      };
      const existant = await partantDe(ctx, cible);
      if (existant?.jockeyId && doc.jockeyId === undefined) doc.jockeyId = existant.jockeyId;
      await upsert(ctx, "partants", existant, doc, bilan);
      const liste = parCourse.get(cible.courseId) ?? [];
      liste.push({ statut, placeArrivee: place });
      parCourse.set(cible.courseId, liste);
    }
    for (const [courseId, liste] of parCourse) {
      const course = await ctx.db.get(courseId);
      const probleme = verifierClassementSansErreur(liste);
      if (probleme) {
        bilan.rejets.push({ ancienId: course?.ancienId ?? courseId, motif: `classement à vérifier, gardé tel quel : ${probleme}` });
      }
      if (course?.statut === "programmee") await ctx.db.patch(courseId, { statut: "declaree" });
    }
    return bilan;
  },
});

// ---------------------------------------------------------------- outils

type TableAvecAncienId = "hippodromes" | "courses" | "licences" | "chevaux" | "ratings";

async function parAncienId<T extends TableAvecAncienId>(ctx: MutationCtx, table: T, ancienId: string) {
  return (await ctx.db
    .query(table)
    // L'index porte le même nom dans les cinq tables.
    .withIndex("par_ancienId" as never, (q: any) => q.eq("ancienId", ancienId))
    .unique()) as Doc<T> | null;
}

async function upsert<T extends "hippodromes" | "courses" | "licences" | "chevaux" | "partants">(
  ctx: MutationCtx,
  table: T,
  existant: Doc<T> | null,
  doc: Omit<Doc<T>, "_id" | "_creationTime">,
  bilan: Bilan,
): Promise<Id<T>> {
  if (existant) {
    await ctx.db.patch(existant._id, doc as never);
    bilan.misAJour++;
    return existant._id;
  }
  bilan.crees++;
  return await ctx.db.insert(table, doc as never);
}

async function personneDeLicence(
  ctx: MutationCtx,
  role: "jockey" | "entraineur" | "proprietaire",
  ancienId: unknown,
): Promise<Id<"personnes"> | undefined> {
  if (!ancienId) return undefined;
  return (await parAncienId(ctx, "licences", `${role}:${String(ancienId)}`))?.personneId;
}

async function coursEtCheval(ctx: MutationCtx, r: { race_id?: unknown; horse_id?: unknown }) {
  if (!r.race_id || !r.horse_id) return null;
  const course = await parAncienId(ctx, "courses", String(r.race_id));
  const cheval = await parAncienId(ctx, "chevaux", String(r.horse_id));
  if (!course || !cheval) return null;
  return { courseId: course._id, chevalId: cheval._id };
}

async function partantDe(ctx: MutationCtx, c: { courseId: Id<"courses">; chevalId: Id<"chevaux"> }) {
  return await ctx.db
    .query("partants")
    .withIndex("par_course_cheval", (q) => q.eq("courseId", c.courseId).eq("chevalId", c.chevalId))
    .unique();
}
