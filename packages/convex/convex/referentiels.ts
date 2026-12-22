import { ConvexError, v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import { mutation, query, type MutationCtx, type QueryCtx } from "./_generated/server";
import { exigerRole } from "./lib/acces";
import { normaliserNom, verifierDate } from "./lib/formats";
import { piste, sexeCheval, typeLicence } from "./schema";

/**
 * Référentiels (étape M2 : remplace /api/admin/referentiels de NestJS) :
 * chevaux, licenciés (jockeys, apprentis, entraîneurs, propriétaires) et
 * hippodromes. Réservés aux opérateurs et aux administrateurs.
 *
 * Une personne peut tenir plusieurs licences (entraîneur et propriétaire,
 * par exemple) : un licencié est une licence et sa personne. Rien ne se
 * supprime, car les courses citent ces fiches : un cheval se retire, une
 * licence expire ou se suspend.
 */

const SAISIE = ["operateur", "administrateur"] as const;
const MAX_LISTE = 1000;

export const type = v.union(v.literal("chevaux"), v.literal("licencies"), v.literal("hippodromes"));

// ---------------------------------------------------------------- lectures

/** Liste d'un référentiel, triée par nom. Pour les licenciés, filtrable par type de licence. */
export const liste = query({
  args: { type, typeLicence: v.optional(typeLicence) },
  handler: async (ctx, args) => {
    await exigerRole(ctx, [...SAISIE]);
    switch (args.type) {
      case "chevaux": {
        const chevaux = await ctx.db.query("chevaux").withIndex("par_nomNormalise").take(MAX_LISTE);
        return chevaux.map((c) => ({
          id: c._id as string,
          libelle: c.nom,
          detail: c.immatriculation,
          actif: c.statut === "actif",
        }));
      }
      case "hippodromes": {
        const hippodromes = await ctx.db.query("hippodromes").take(MAX_LISTE);
        return hippodromes
          .map((h) => ({ id: h._id as string, libelle: h.nom, detail: h.code, actif: true }))
          .sort(parLibelle);
      }
      case "licencies": {
        const licences = args.typeLicence
          ? await ctx.db
              .query("licences")
              .withIndex("par_type_statut", (q) => q.eq("type", args.typeLicence!))
              .take(MAX_LISTE)
          : await ctx.db.query("licences").take(MAX_LISTE);
        const lignes = await Promise.all(
          licences.map(async (l) => ({
            id: l._id as string,
            personneId: l.personneId as string,
            libelle: (await ctx.db.get(l.personneId))?.nomAffiche ?? "?",
            detail: `${LIBELLES_LICENCE[l.type]} ${l.numero}`,
            actif: l.statut === "active",
          })),
        );
        return lignes.sort(parLibelle);
      }
    }
  },
});

export const cheval = query({
  // Chaîne libre (adresse de la page) : un identifiant mal formé donne null, comme une fiche inconnue.
  args: { id: v.string() },
  handler: async (ctx, args) => {
    await exigerRole(ctx, [...SAISIE]);
    const id = ctx.db.normalizeId("chevaux", args.id);
    return id === null ? null : await ctx.db.get(id);
  },
});

export const licencie = query({
  args: { id: v.string() },
  handler: async (ctx, args) => {
    await exigerRole(ctx, [...SAISIE]);
    const id = ctx.db.normalizeId("licences", args.id);
    const licence = id === null ? null : await ctx.db.get(id);
    if (licence === null) return null;
    const personne = await ctx.db.get(licence.personneId);
    const autres = await ctx.db
      .query("licences")
      .withIndex("par_personne", (q) => q.eq("personneId", licence.personneId))
      .take(10);
    return {
      licence,
      personne,
      autresLicences: autres.filter((l) => l._id !== id).map((l) => ({ id: l._id, type: l.type, numero: l.numero })),
    };
  },
});

export const hippodrome = query({
  // Chaîne libre (adresse de la page) : un identifiant mal formé donne null, comme une fiche inconnue.
  args: { id: v.string() },
  handler: async (ctx, args) => {
    await exigerRole(ctx, [...SAISIE]);
    const id = ctx.db.normalizeId("hippodromes", args.id);
    return id === null ? null : await ctx.db.get(id);
  },
});

// ---------------------------------------------------------------- écritures

const champsCheval = {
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
  actif: v.boolean(),
};

/** Crée (sans `id`) ou modifie un cheval. Un cheval retiré ne peut plus être engagé. */
export const enregistrerCheval = mutation({
  args: { id: v.optional(v.id("chevaux")), ...champsCheval },
  handler: async (ctx, { id, actif, ...champs }) => {
    await exigerRole(ctx, [...SAISIE]);
    const c = {
      ...champs,
      nom: texte(champs.nom, "nom", 80),
      immatriculation: texte(champs.immatriculation, "immatriculation", 40),
      robe: facultatif(champs.robe, "robe", 40),
      race: facultatif(champs.race, "race", 60),
      paysNaissance: facultatif(champs.paysNaissance, "paysNaissance", 60),
      pere: facultatif(champs.pere, "pere", 80),
      mere: facultatif(champs.mere, "mere", 80),
    };
    if (c.dateNaissance !== undefined) verifierDate(c.dateNaissance, "dateNaissance");
    if (c.proprietaireId) await exigerLicence(ctx, c.proprietaireId, ["proprietaire"], "PROPRIETAIRE_SANS_LICENCE");
    if (c.entraineurId) await exigerLicence(ctx, c.entraineurId, ["entraineur"], "ENTRAINEUR_SANS_LICENCE");
    const doublon = await ctx.db
      .query("chevaux")
      .withIndex("par_immatriculation", (q) => q.eq("immatriculation", c.immatriculation))
      .unique();
    if (doublon && doublon._id !== id) throw new ConvexError({ code: "IMMATRICULATION_DEJA_PRISE" });
    const valeur = { ...c, nomNormalise: normaliserNom(c.nom), statut: actif ? ("actif" as const) : ("retire" as const) };
    if (id === undefined) return await ctx.db.insert("chevaux", valeur);
    if ((await ctx.db.get(id)) === null) throw new ConvexError({ code: "FICHE_INTROUVABLE" });
    await ctx.db.patch(id, valeur);
    return id;
  },
});

const statutLicence = v.union(v.literal("active"), v.literal("suspendue"), v.literal("expiree"));

/**
 * Crée ou modifie un licencié : la personne (ou l'écurie) et sa licence.
 * Avec `personneId`, la licence est ajoutée à une personne existante.
 */
export const enregistrerLicencie = mutation({
  args: {
    id: v.optional(v.id("licences")),
    personneId: v.optional(v.id("personnes")),
    personne: v.object({
      type: v.union(v.literal("personne"), v.literal("ecurie")),
      prenom: v.optional(v.string()),
      nom: v.string(),
      nationalite: v.optional(v.string()),
    }),
    licence: v.object({
      type: typeLicence,
      numero: v.string(),
      statut: statutLicence,
      saison: v.optional(v.number()),
      debut: v.optional(v.string()),
      fin: v.optional(v.string()),
      couleurs: v.optional(v.string()),
    }),
  },
  handler: async (ctx, { id, personneId, personne, licence }) => {
    await exigerRole(ctx, [...SAISIE]);
    const p = {
      type: personne.type,
      prenom: personne.type === "ecurie" ? undefined : facultatif(personne.prenom, "prenom", 60),
      nom: texte(personne.nom, "nom", personne.type === "ecurie" ? 100 : 60),
      nationalite: facultatif(personne.nationalite, "nationalite", 60),
    };
    const nomAffiche = [p.prenom, p.nom].filter(Boolean).join(" ");
    const l = {
      ...licence,
      numero: texte(licence.numero, "numero", 40).toUpperCase(),
      couleurs: licence.type === "proprietaire" ? facultatif(licence.couleurs, "couleurs", 200) : undefined,
    };
    if (l.debut !== undefined) verifierDate(l.debut, "debut");
    if (l.fin !== undefined) verifierDate(l.fin, "fin");
    if (l.debut !== undefined && l.fin !== undefined && l.fin < l.debut) throw new ConvexError({ code: "PERIODE_INVALIDE" });
    if (l.saison !== undefined && (!Number.isInteger(l.saison) || l.saison < 1900 || l.saison > 2200)) {
      throw new ConvexError({ code: "SAISON_INVALIDE" });
    }
    const doublon = await ctx.db
      .query("licences")
      .withIndex("par_numero", (q) => q.eq("numero", l.numero))
      .unique();
    if (doublon && doublon._id !== id) throw new ConvexError({ code: "NUMERO_LICENCE_DEJA_PRIS" });

    if (id !== undefined) {
      const existante = await ctx.db.get(id);
      if (existante === null) throw new ConvexError({ code: "FICHE_INTROUVABLE" });
      if (existante.type !== l.type) await exigerTypeLibre(ctx, existante.personneId, l.type, id);
      await ctx.db.patch(existante.personneId, { ...p, nomAffiche });
      await ctx.db.patch(id, l);
      return id;
    }
    let pid = personneId;
    if (pid === undefined) {
      pid = await ctx.db.insert("personnes", { ...p, nomAffiche });
    } else {
      if ((await ctx.db.get(pid)) === null) throw new ConvexError({ code: "FICHE_INTROUVABLE" });
      await exigerTypeLibre(ctx, pid, l.type);
      await ctx.db.patch(pid, { ...p, nomAffiche });
    }
    return await ctx.db.insert("licences", { ...l, personneId: pid });
  },
});

/** Crée ou modifie un hippodrome. Le code (majuscules, chiffres, tirets) est unique. */
export const enregistrerHippodrome = mutation({
  args: {
    id: v.optional(v.id("hippodromes")),
    nom: v.string(),
    code: v.string(),
    ville: v.optional(v.string()),
    pistes: v.array(piste),
  },
  handler: async (ctx, { id, ...champs }) => {
    await exigerRole(ctx, [...SAISIE]);
    const h = {
      nom: texte(champs.nom, "nom", 100),
      code: texte(champs.code, "code", 20).toUpperCase(),
      ville: facultatif(champs.ville, "ville", 100),
      pistes: [...new Set(champs.pistes)],
    };
    if (!/^[A-Z0-9-]+$/.test(h.code)) throw new ConvexError({ code: "CODE_INVALIDE" });
    if (h.pistes.length === 0) throw new ConvexError({ code: "PISTE_MANQUANTE" });
    const doublon = await ctx.db
      .query("hippodromes")
      .withIndex("par_code", (q) => q.eq("code", h.code))
      .unique();
    if (doublon && doublon._id !== id) throw new ConvexError({ code: "CODE_DEJA_PRIS" });
    if (id === undefined) return await ctx.db.insert("hippodromes", h);
    if ((await ctx.db.get(id)) === null) throw new ConvexError({ code: "FICHE_INTROUVABLE" });
    await ctx.db.patch(id, h);
    return id;
  },
});

// ---------------------------------------------------------------- outils

export const LIBELLES_LICENCE: Record<Doc<"licences">["type"], string> = {
  jockey: "Jockey",
  apprenti: "Apprenti",
  entraineur: "Entraîneur",
  proprietaire: "Propriétaire",
};

/** Texte obligatoire, sans blancs autour, borné. */
function texte(valeur: string, champ: string, max: number): string {
  const t = valeur.trim();
  if (t === "") throw new ConvexError({ code: "CHAMP_REQUIS", champ });
  if (t.length > max) throw new ConvexError({ code: "TROP_LONG", champ, max });
  return t;
}

/** Texte facultatif : vide → absent. */
function facultatif(valeur: string | undefined, champ: string, max: number): string | undefined {
  const t = valeur?.trim();
  if (!t) return undefined;
  if (t.length > max) throw new ConvexError({ code: "TROP_LONG", champ, max });
  return t;
}

async function licencesDe(ctx: QueryCtx, personneId: Id<"personnes">) {
  return await ctx.db
    .query("licences")
    .withIndex("par_personne", (q) => q.eq("personneId", personneId))
    .take(10);
}

async function exigerLicence(
  ctx: QueryCtx,
  personneId: Id<"personnes">,
  types: Doc<"licences">["type"][],
  code: string,
) {
  const licences = await licencesDe(ctx, personneId);
  if (!licences.some((l) => types.includes(l.type))) throw new ConvexError({ code });
}

/** Une personne n'a qu'une licence de chaque type. */
async function exigerTypeLibre(
  ctx: MutationCtx,
  personneId: Id<"personnes">,
  type: Doc<"licences">["type"],
  sauf?: Id<"licences">,
) {
  const licences = await licencesDe(ctx, personneId);
  if (licences.some((l) => l.type === type && l._id !== sauf)) throw new ConvexError({ code: "LICENCE_DEJA_TENUE", type });
}

const parLibelle = (a: { libelle: string }, b: { libelle: string }) => a.libelle.localeCompare(b.libelle, "fr");
