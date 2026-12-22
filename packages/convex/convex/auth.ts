import { ConvexError, v } from "convex/values";
import { setupConvexAuth } from "@convex-dev/auth/server";
import { setupUsernamePassword } from "@convex-dev/auth/methods/username-password/server";
import { components, internal } from "./_generated/api";
import { internalMutation } from "./_generated/server";

/**
 * Connexion par identifiant et mot de passe (Convex Auth).
 *
 * - Pas d'inscription libre : seuls les administrateurs créent des comptes
 *   (`comptes:creer`). `signUpWithUsernamePassword` n'est donc pas exporté.
 * - Le changement de mot de passe passe par `comptes:changerMotDePasse`, qui
 *   lève aussi l'obligation de changer un mot de passe provisoire.
 * - Un compte désactivé ne peut plus se connecter (`surConnexion`).
 */
// Sessions : un jeton d'accès d'une minute (une session fermée ou révoquée
// cesse d'ouvrir l'accès dès l'appel suivant : getAuthUserId relit la
// session) ; fermeture après 12 h sans activité, et au plus tard 30 jours.
const auth = setupConvexAuth({
  component: components.auth,
  refreshInactivityTimeoutSeconds: 12 * 60 * 60,
  sessionMaxLifetimeSeconds: 30 * 24 * 60 * 60,
});
export const { signOut, refreshSession, isAuthenticated } = auth;

export const { signInWithUsernamePassword } = setupUsernamePassword(auth, {
  component: components.authPassword,
  usernameComponent: components.authUsername,
}).attachUserCallbacks({
  createUser: internal.auth.creerUtilisateur,
  onSignIn: internal.auth.surConnexion,
});

const methode = v.object({ name: v.string(), profile: v.any() });

/** Appelé seulement par une inscription libre, qui n'est pas ouverte. */
export const creerUtilisateur = internalMutation({
  args: { method: methode },
  returns: v.id("users"),
  handler: async () => {
    throw new ConvexError({ code: "INSCRIPTION_FERMEE" });
  },
});

/** À chaque connexion : refuse un compte désactivé, note la date. */
export const surConnexion = internalMutation({
  args: { method: methode, userId: v.id("users") },
  returns: v.null(),
  handler: async (ctx, { userId }) => {
    const profil = await ctx.db
      .query("profils")
      .withIndex("par_user", (q) => q.eq("userId", userId))
      .unique();
    if (profil === null || !profil.actif) throw new ConvexError({ code: "COMPTE_DESACTIVE" });
    await ctx.db.patch(profil._id, { derniereConnexion: Date.now() });
    return null;
  },
});
