import { redirect, type RouterContextProvider } from "react-router";
import { sessionDe, type Moi, type SessionConvex } from "~/server/convex/session.server";

/**
 * Authentification du site (étape M2) : Convex Auth.
 *
 * Une seule autorité : la session Convex (cookies httpOnly, voir
 * ~/server/convex/session.server). Le compte et son rôle sont relus dans
 * Convex à chaque requête ; chaque fonction Convex vérifie aussi le rôle
 * côté serveur, les contrôles ci-dessous ne servent qu'à la navigation.
 */

export type Role = "member" | "operator" | "admin";

export interface User {
  identifiant: string;
  name: string;
  role: Role;
  /** Mot de passe provisoire : à changer avant toute autre page privée. */
  doitChangerMotDePasse: boolean;
}

/** Page de changement de mot de passe (seule page privée d'un compte provisoire). */
export const PAGE_MOT_DE_PASSE = "/mot-de-passe";

const ROLES: Record<Moi["role"], Role> = { membre: "member", operateur: "operator", administrateur: "admin" };

export function versUser(moi: Moi | null): User | null {
  if (moi === null || !moi.actif) return null;
  return {
    identifiant: moi.identifiant ?? "",
    name: moi.nomAffiche,
    role: ROLES[moi.role],
    doitChangerMotDePasse: moi.motDePasseProvisoire,
  };
}

type Args = { request: Request; context: Readonly<RouterContextProvider> };

/** Le compte connecté, ou null. Convex injoignable : traité comme non connecté. */
export async function getOptionalUser({ context }: Pick<Args, "context">): Promise<User | null> {
  try {
    return versUser(await sessionDe(context).moi());
  } catch (error) {
    if (error instanceof Response) return null;
    console.error("Lecture de la session impossible :", error);
    return null;
  }
}

/** Connexion obligatoire ; rôles autorisés en option. */
export async function requireAuth(args: Args, allowedRoles?: Role[]): Promise<User> {
  const user = await getOptionalUser(args);
  const chemin = new URL(args.request.url).pathname;
  if (!user) throw redirect(`/login?redirectTo=${encodeURIComponent(chemin)}`);
  if (user.doitChangerMotDePasse && chemin !== PAGE_MOT_DE_PASSE) throw redirect(PAGE_MOT_DE_PASSE);
  if (allowedRoles?.length && !allowedRoles.includes(user.role)) {
    throw new Response("Accès refusé", { status: 403 });
  }
  return user;
}

/** Client Convex au nom du visiteur connecté (après requireAuth). */
export async function clientConvex({ context }: Pick<Args, "context">) {
  return await sessionDe(context).client();
}

// ---------------------------------------------------------------- connexion / déconnexion

export type IssueConnexion =
  | { ok: true; user: User }
  | { ok: false; raison: "identifiants" | "trop_de_tentatives" | "compte_desactive" | "indisponible" };

/** Connexion ; les cookies de session sont posés par le middleware sur la réponse. */
export async function connecter(session: SessionConvex, identifiant: string, motDePasse: string): Promise<IssueConnexion> {
  try {
    const r = await session.connecter(identifiant, motDePasse);
    if (!r.ok) return { ok: false, raison: r.erreur === "RATE_LIMITED" ? "trop_de_tentatives" : "identifiants" };
    const user = versUser(await session.moi());
    return user ? { ok: true, user } : { ok: false, raison: "indisponible" };
  } catch (e) {
    if (codeErreur(e) === "COMPTE_DESACTIVE") return { ok: false, raison: "compte_desactive" };
    console.error("Connexion impossible :", e);
    return { ok: false, raison: "indisponible" };
  }
}

/** Déconnexion : ferme la session Convex et efface les cookies. */
export async function logout({ context }: Pick<Args, "context">, redirectTo = "/login") {
  await sessionDe(context).deconnecter();
  return redirect(redirectTo);
}

/** Code d'une ConvexError ({ code: "…" }), ou null. */
export function codeErreur(e: unknown): string | null {
  const donnees = (e as { data?: unknown } | null)?.data;
  if (typeof donnees === "object" && donnees !== null && typeof (donnees as { code?: unknown }).code === "string") {
    return (donnees as { code: string }).code;
  }
  return null;
}

/** N'accepte qu'un chemin interne comme destination après connexion. */
export function destinationSure(valeur: string | null | undefined, defaut = "/dashboard"): string {
  if (!valeur || !valeur.startsWith("/") || valeur.startsWith("//") || valeur.startsWith("/\\")) return defaut;
  return valeur;
}
