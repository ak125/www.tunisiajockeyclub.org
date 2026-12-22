import { getAuthUserId } from "@convex-dev/auth/server";
import { ConvexError, v } from "convex/values";
import { components, internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import {
  action,
  internalAction,
  internalMutation,
  internalQuery,
  mutation,
  query,
  type MutationCtx,
} from "./_generated/server";
import { exigerRole, profilCourant } from "./lib/acces";
import { role } from "./schema";

/**
 * Gestion des comptes (étape M1 : remplace /api/admin/comptes de NestJS).
 *
 * - Les administrateurs créent les comptes ; le mot de passe provisoire n'est
 *   montré qu'une fois et doit être changé à la première connexion.
 * - Il reste toujours au moins un administrateur actif, et un administrateur
 *   ne peut ni se retirer ses droits ni se désactiver.
 * - Désactiver un compte ou réinitialiser son mot de passe ferme ses sessions.
 * - Chaque changement est inscrit au journal, sans aucun mot de passe.
 */

export const LONGUEUR_MIN_MOT_DE_PASSE = 12;
const LONGUEUR_PROVISOIRE = 16;
/** prenom.nom, 3 à 64 caractères : minuscules sans accent, chiffres, point, tiret, tiret bas. */
export const FORMAT_IDENTIFIANT = /^[a-z0-9](?:[a-z0-9._-]{1,62})[a-z0-9]$/;
// Sans caractères ambigus (0/O, 1/l/I), pour un mot de passe lu à voix haute.
const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789";

function motDePasseProvisoire(): string {
  const octets = new Uint32Array(LONGUEUR_PROVISOIRE);
  crypto.getRandomValues(octets);
  return Array.from(octets, (n) => ALPHABET[n % ALPHABET.length]).join("");
}

/** Règles locales, vérifiées avant tout appel qui compte une tentative. */
function erreurNouveauMotDePasse(motDePasse: string): string | null {
  if (motDePasse.length < LONGUEUR_MIN_MOT_DE_PASSE) return "TROP_COURT";
  if (motDePasse.length > 100) return "TROP_LONG";
  if (motDePasse.trim() !== motDePasse) return "ESPACES_AUTOUR";
  return null;
}

async function journaliser(
  ctx: MutationCtx,
  profilId: Id<"profils">,
  evenement: Doc<"journalComptes">["evenement"],
  auteur: Doc<"profils"> | null,
  detail?: string,
) {
  await ctx.db.insert("journalComptes", { profilId, evenement, auteurProfilId: auteur?._id, detail });
}

async function fermerSessions(ctx: MutationCtx, userId: Id<"users">, sauf?: string) {
  const sessions = await ctx.runQuery(components.auth.public.listSessions, { userId });
  const aFermer = sessions.map((s) => s.sessionId).filter((id) => id !== sauf);
  if (aFermer.length > 0) await ctx.runMutation(components.auth.public.revokeSessions, { sessionIds: aFermer });
}

async function administrateursActifs(ctx: MutationCtx) {
  return await ctx.db
    .query("profils")
    .withIndex("par_role_actif", (q) => q.eq("role", "administrateur").eq("actif", true))
    .take(2);
}

async function profilCible(ctx: MutationCtx, profilId: Id<"profils">) {
  const profil = await ctx.db.get(profilId);
  if (profil === null) throw new ConvexError({ code: "COMPTE_INTROUVABLE" });
  return profil;
}

// ------------------------------------------------------------ lectures

/** Le compte connecté, pour l'en-tête et « Mon espace ». */
export const moi = query({
  args: {},
  handler: async (ctx) => {
    const profil = await profilCourant(ctx);
    if (profil === null) return null;
    const identifiant = await ctx.runQuery(components.authUsername.public.getUsername, { userId: profil.userId });
    return {
      nomAffiche: profil.nomAffiche,
      identifiant,
      role: profil.role,
      actif: profil.actif,
      motDePasseProvisoire: profil.motDePasseProvisoire,
    };
  },
});

/** Liste des comptes (administrateurs). */
export const liste = query({
  args: {},
  handler: async (ctx) => {
    await exigerRole(ctx, ["administrateur"]);
    const profils = await ctx.db.query("profils").collect();
    const lignes = [];
    for (const p of profils) {
      lignes.push({
        profilId: p._id,
        nomAffiche: p.nomAffiche,
        identifiant: await ctx.runQuery(components.authUsername.public.getUsername, { userId: p.userId }),
        role: p.role,
        actif: p.actif,
        motDePasseProvisoire: p.motDePasseProvisoire,
        derniereConnexion: p.derniereConnexion ?? null,
      });
    }
    return lignes.sort((a, b) => a.nomAffiche.localeCompare(b.nomAffiche, "fr"));
  },
});

/** Un compte (administrateurs) ; estMoi : c'est le compte de l'administrateur connecté. */
export const fiche = query({
  // Chaîne libre (adresse de la page) : un identifiant mal formé donne null, comme un compte inconnu.
  args: { profilId: v.string() },
  handler: async (ctx, args) => {
    const moi = await exigerRole(ctx, ["administrateur"]);
    const profilId = ctx.db.normalizeId("profils", args.profilId);
    const p = profilId === null ? null : await ctx.db.get(profilId);
    if (p === null) return null;
    return {
      profilId: p._id,
      nomAffiche: p.nomAffiche,
      identifiant: await ctx.runQuery(components.authUsername.public.getUsername, { userId: p.userId }),
      role: p.role,
      actif: p.actif,
      motDePasseProvisoire: p.motDePasseProvisoire,
      derniereConnexion: p.derniereConnexion ?? null,
      estMoi: p._id === moi._id,
    };
  },
});

/** Historique d'un compte (administrateurs), le plus récent d'abord. */
export const journal = query({
  args: { profilId: v.id("profils") },
  handler: async (ctx, { profilId }) => {
    await exigerRole(ctx, ["administrateur"]);
    const lignes = await ctx.db
      .query("journalComptes")
      .withIndex("par_profil", (q) => q.eq("profilId", profilId))
      .order("desc")
      .take(100);
    const auteurs = new Map<string, string>();
    for (const l of lignes) {
      if (l.auteurProfilId && !auteurs.has(l.auteurProfilId)) {
        auteurs.set(l.auteurProfilId, (await ctx.db.get(l.auteurProfilId))?.nomAffiche ?? "");
      }
    }
    return lignes.map((l) => ({
      le: l._creationTime,
      evenement: l.evenement,
      detail: l.detail ?? null,
      auteur: l.auteurProfilId ? (auteurs.get(l.auteurProfilId) ?? null) : null,
    }));
  },
});

// ------------------------------------------------------------ création

const champsCreation = {
  identifiant: v.string(),
  nomAffiche: v.string(),
  role,
};

/**
 * Crée un compte et renvoie son mot de passe provisoire, montré une seule
 * fois. Action : le tirage aléatoire ne peut pas se faire dans une mutation.
 */
export const creer = action({
  args: champsCreation,
  handler: async (ctx, args): Promise<{ profilId: Id<"profils">; motDePasseProvisoire: string }> => {
    const auteur = await ctx.runQuery(internal.comptes.administrateurConnecte, {});
    const motDePasse = motDePasseProvisoire();
    const profilId: Id<"profils"> = await ctx.runMutation(internal.comptes.creerInterne, {
      ...args,
      motDePasse,
      auteurProfilId: auteur._id,
    });
    return { profilId, motDePasseProvisoire: motDePasse };
  },
});

/** Premier administrateur, depuis la ligne de commande seulement (`npx convex run`). */
export const amorcer = internalAction({
  args: { identifiant: v.string(), nomAffiche: v.string() },
  handler: async (ctx, args): Promise<{ motDePasseProvisoire: string }> => {
    const motDePasse = motDePasseProvisoire();
    await ctx.runMutation(internal.comptes.creerInterne, { ...args, role: "administrateur", motDePasse, premier: true });
    return { motDePasseProvisoire: motDePasse };
  },
});

export const administrateurConnecte = internalQuery({
  args: {},
  handler: async (ctx) => await exigerRole(ctx, ["administrateur"]),
});

export const creerInterne = internalMutation({
  args: {
    ...champsCreation,
    motDePasse: v.string(),
    auteurProfilId: v.optional(v.id("profils")),
    premier: v.optional(v.boolean()),
    /** Comptes fictifs de recette seulement (demo:comptesRecette) : mot de passe définitif. */
    definitif: v.optional(v.boolean()),
  },
  handler: async (ctx, { identifiant, nomAffiche, role, motDePasse, auteurProfilId, premier, definitif }) => {
    const nom = nomAffiche.trim();
    const id = identifiant.trim().toLowerCase();
    if (nom === "") throw new ConvexError({ code: "NOM_MANQUANT" });
    // Convex Auth n'écarte que les identifiants malformés : la règle du site est plus stricte.
    if (!FORMAT_IDENTIFIANT.test(id)) throw new ConvexError({ code: "IDENTIFIANT_INVALIDE" });
    if (premier && (await administrateursActifs(ctx)).length > 0) {
      throw new ConvexError({ code: "ADMINISTRATEUR_EXISTANT" });
    }
    const pris = await ctx.runQuery(components.authUsername.public.getUserIdByUsername, { username: id });
    if (pris !== null) throw new ConvexError({ code: "IDENTIFIANT_PRIS" });

    const userId = await ctx.db.insert("users", { nomAffiche: nom });
    await ctx.runMutation(components.auth.public.markUserIdCreated, { userId });
    const u = await ctx.runMutation(components.authUsername.public.setUsername, { userId, username: id });
    if (!u.success) throw new ConvexError({ code: "IDENTIFIANT_INVALIDE", detail: u.userError.error });
    // Fonction « dangereuse » de Convex Auth : elle pose un mot de passe sans
    // preuve. Elle n'est appelée qu'ici et à la réinitialisation, après le
    // contrôle du rôle administrateur.
    const p = await ctx.runMutation(components.authPassword.public._internal_dangerous_setPassword, {
      userId,
      password: motDePasse,
      minimumLength: LONGUEUR_MIN_MOT_DE_PASSE,
    });
    if (!p.success) throw new Error(`Mot de passe provisoire refusé : ${p.userError.error}`);

    const profilId = await ctx.db.insert("profils", {
      userId,
      nomAffiche: nom,
      role,
      actif: true,
      motDePasseProvisoire: definitif !== true,
    });
    const auteur = auteurProfilId ? await ctx.db.get(auteurProfilId) : null;
    await journaliser(ctx, profilId, "creation", auteur, role);
    return profilId;
  },
});

// ------------------------------------------------------------ administration

export const changerRole = mutation({
  args: { profilId: v.id("profils"), role },
  handler: async (ctx, { profilId, role: nouveau }) => {
    const auteur = await exigerRole(ctx, ["administrateur"]);
    const cible = await profilCible(ctx, profilId);
    if (cible._id === auteur._id) throw new ConvexError({ code: "PROPRE_COMPTE" });
    if (cible.role === nouveau) return null;
    if (cible.role === "administrateur" && cible.actif && (await administrateursActifs(ctx)).length < 2) {
      throw new ConvexError({ code: "DERNIER_ADMINISTRATEUR" });
    }
    await ctx.db.patch(profilId, { role: nouveau });
    await journaliser(ctx, profilId, "role", auteur, `${cible.role} → ${nouveau}`);
    return null;
  },
});

export const changerActivation = mutation({
  args: { profilId: v.id("profils"), actif: v.boolean() },
  handler: async (ctx, { profilId, actif }) => {
    const auteur = await exigerRole(ctx, ["administrateur"]);
    const cible = await profilCible(ctx, profilId);
    if (cible._id === auteur._id) throw new ConvexError({ code: "PROPRE_COMPTE" });
    if (cible.actif === actif) return null;
    if (!actif && cible.role === "administrateur" && (await administrateursActifs(ctx)).length < 2) {
      throw new ConvexError({ code: "DERNIER_ADMINISTRATEUR" });
    }
    await ctx.db.patch(profilId, { actif });
    if (!actif) await fermerSessions(ctx, cible.userId);
    await journaliser(ctx, profilId, actif ? "activation" : "desactivation", auteur);
    return null;
  },
});

/**
 * Fiche d'un compte en une transaction : nom affiché, puis rôle et activation
 * (absents pour son propre compte). Mêmes garde-fous que changerRole et
 * changerActivation ; rien n'est écrit si l'un d'eux refuse.
 */
export const modifier = mutation({
  args: { profilId: v.id("profils"), nomAffiche: v.string(), role: v.optional(role), actif: v.optional(v.boolean()) },
  handler: async (ctx, { profilId, nomAffiche, role: nouveauRole, actif }) => {
    const auteur = await exigerRole(ctx, ["administrateur"]);
    const cible = await profilCible(ctx, profilId);
    const nom = nomAffiche.trim();
    if (nom === "") throw new ConvexError({ code: "NOM_MANQUANT" });
    if (nom.length > 120) throw new ConvexError({ code: "TROP_LONG", champ: "nom" });
    const changeRole = nouveauRole !== undefined && nouveauRole !== cible.role;
    const changeActif = actif !== undefined && actif !== cible.actif;
    if ((changeRole || changeActif) && cible._id === auteur._id) throw new ConvexError({ code: "PROPRE_COMPTE" });
    const perdAdmin = cible.role === "administrateur" && cible.actif && (changeRole || (changeActif && !actif));
    if (perdAdmin && (await administrateursActifs(ctx)).length < 2) {
      throw new ConvexError({ code: "DERNIER_ADMINISTRATEUR" });
    }
    if (nom !== cible.nomAffiche) {
      await ctx.db.patch(profilId, { nomAffiche: nom });
      await ctx.db.patch(cible.userId, { nomAffiche: nom });
      await journaliser(ctx, profilId, "identite", auteur, `${cible.nomAffiche} → ${nom}`);
    }
    if (changeRole) {
      await ctx.db.patch(profilId, { role: nouveauRole });
      await journaliser(ctx, profilId, "role", auteur, `${cible.role} → ${nouveauRole}`);
    }
    if (changeActif) {
      await ctx.db.patch(profilId, { actif });
      if (!actif) await fermerSessions(ctx, cible.userId);
      await journaliser(ctx, profilId, actif ? "activation" : "desactivation", auteur);
    }
    return null;
  },
});

/** Nouveau mot de passe provisoire, montré une fois ; ferme les sessions du compte. */
export const reinitialiserMotDePasse = action({
  args: { profilId: v.id("profils") },
  handler: async (ctx, { profilId }): Promise<{ motDePasseProvisoire: string }> => {
    const auteur = await ctx.runQuery(internal.comptes.administrateurConnecte, {});
    const motDePasse = motDePasseProvisoire();
    await ctx.runMutation(internal.comptes.reinitialiserInterne, { profilId, motDePasse, auteurProfilId: auteur._id });
    return { motDePasseProvisoire: motDePasse };
  },
});

export const reinitialiserInterne = internalMutation({
  args: { profilId: v.id("profils"), motDePasse: v.string(), auteurProfilId: v.id("profils") },
  handler: async (ctx, { profilId, motDePasse, auteurProfilId }) => {
    const cible = await profilCible(ctx, profilId);
    if (cible._id === auteurProfilId) throw new ConvexError({ code: "PROPRE_COMPTE" });
    const p = await ctx.runMutation(components.authPassword.public._internal_dangerous_setPassword, {
      userId: cible.userId,
      password: motDePasse,
      minimumLength: LONGUEUR_MIN_MOT_DE_PASSE,
    });
    if (!p.success) throw new Error(`Mot de passe provisoire refusé : ${p.userError.error}`);
    await ctx.db.patch(profilId, { motDePasseProvisoire: true });
    await fermerSessions(ctx, cible.userId);
    await journaliser(ctx, profilId, "reinitialisation", await ctx.db.get(auteurProfilId));
    return null;
  },
});

// ------------------------------------------------------------ son propre compte

/**
 * Changer son mot de passe : vérifie l'actuel (tentatives limitées par Convex
 * Auth), pose le nouveau, lève l'obligation de changement et ferme les autres
 * sessions du compte. Tout se fait dans une seule transaction.
 */
export const changerMotDePasse = mutation({
  args: { actuel: v.string(), nouveau: v.string() },
  handler: async (ctx, { actuel, nouveau }) => {
    const identite = await ctx.auth.getUserIdentity();
    const userId = await getAuthUserId(ctx);
    if (identite === null || userId === null) throw new ConvexError({ code: "NON_CONNECTE" });
    const profil = await profilCourant(ctx);
    if (profil === null || !profil.actif) throw new ConvexError({ code: "COMPTE_DESACTIVE" });

    const erreur = erreurNouveauMotDePasse(nouveau);
    if (erreur !== null) return { ok: false as const, erreur };
    if (nouveau === actuel) return { ok: false as const, erreur: "IDENTIQUE" };

    const verif = await ctx.runMutation(components.authPassword.public.verifyPassword, { userId, password: actuel });
    if (!verif.success) {
      return { ok: false as const, erreur: verif.userError.error === "RATE_LIMITED" ? "TROP_DE_TENTATIVES" : "MOT_DE_PASSE_ACTUEL_INCORRECT" };
    }
    const p = await ctx.runMutation(components.authPassword.public._internal_dangerous_setPassword, {
      userId,
      password: nouveau,
      minimumLength: LONGUEUR_MIN_MOT_DE_PASSE,
    });
    if (!p.success) return { ok: false as const, erreur: p.userError.error };

    await ctx.db.patch(profil._id, { motDePasseProvisoire: false });
    await fermerSessions(ctx, userId, identite.subject);
    await journaliser(ctx, profil._id, "changement_mot_de_passe", profil);
    return { ok: true as const };
  },
});
