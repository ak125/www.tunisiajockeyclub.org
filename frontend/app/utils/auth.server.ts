import { redirect, type AppLoadContext } from "react-router";

/**
 * Authentification du site (étape 07).
 *
 * Une seule autorité : la session du backend (Passport, stockée dans Redis,
 * cookie `tjc.sid` httpOnly). Le frontend ne garde aucune copie de
 * l'utilisateur dans un cookie : il demande au backend, avec le cookie du
 * visiteur, qui est connecté. Le rôle est relu en base à chaque requête.
 */

export type Role = "member" | "operator" | "admin";

export interface User {
  id: string;
  email: string;
  firstName: string | null;
  lastName: string | null;
  role: Role;
  /** Mot de passe provisoire : à changer avant toute autre page privée. */
  doitChangerMotDePasse: boolean;
  /** Nom affichable, calculé. */
  name: string;
}

/** Page de changement de mot de passe (seule page privée d'un compte provisoire). */
export const PAGE_MOT_DE_PASSE = "/mot-de-passe";

const API_BASE_URL = process.env.API_URL_INTERNE || "http://localhost:3000";

function versUser(brut: unknown): User | null {
  if (typeof brut !== "object" || brut === null) return null;
  const u = brut as Record<string, unknown>;
  if (typeof u.id !== "string" || typeof u.email !== "string") return null;
  const role: Role = u.role === "admin" || u.role === "operator" ? u.role : "member";
  const firstName = typeof u.firstName === "string" ? u.firstName : null;
  const lastName = typeof u.lastName === "string" ? u.lastName : null;
  return {
    id: u.id,
    email: u.email,
    firstName,
    lastName,
    role,
    doitChangerMotDePasse: u.doitChangerMotDePasse === true,
    name: [firstName, lastName].filter(Boolean).join(" ") || u.email,
  };
}

/**
 * En-têtes à transmettre au backend pour agir au nom du visiteur : son
 * cookie, et le protocole de sa requête (le cookie de session est
 * « Secure » en production, posé seulement si la requête est en HTTPS).
 */
export function enTetesVisiteur(request: Request): Record<string, string> {
  const entetes: Record<string, string> = {
    "x-forwarded-proto": new URL(request.url).protocol.replace(":", ""),
  };
  const cookie = request.headers.get("cookie");
  if (cookie) entetes.cookie = cookie;
  return entetes;
}

// Une seule question au backend par requête, même si plusieurs loaders demandent.
const cache = new WeakMap<Request, Promise<User | null>>();

export function getUserFromSession(request: Request): Promise<User | null> {
  let enCours = cache.get(request);
  if (!enCours) {
    enCours = lireUtilisateur(request);
    cache.set(request, enCours);
  }
  return enCours;
}

async function lireUtilisateur(request: Request): Promise<User | null> {
  if (!request.headers.get("cookie")) return null;
  try {
    const reponse = await fetch(`${API_BASE_URL}/api/auth/moi`, {
      headers: { accept: "application/json", ...enTetesVisiteur(request) },
      signal: AbortSignal.timeout(3000),
    });
    if (reponse.status === 401) return null;
    if (!reponse.ok) throw new Error(`HTTP ${reponse.status}`);
    const corps = (await reponse.json()) as { user?: unknown };
    return versUser(corps.user);
  } catch (error) {
    // Backend injoignable : on traite le visiteur comme non connecté
    // (aucun accès privé n'est accordé en cas de doute).
    console.error("Lecture de la session impossible :", error);
    return null;
  }
}

/** Utilisateur déjà résolu par le backend (contexte de chargement). */
export async function getUserFromContext(context: AppLoadContext): Promise<User | null> {
  return versUser((context as { user?: unknown } | undefined)?.user);
}

export async function getOptionalUser(
  requestOrContext: Request | { context: AppLoadContext },
): Promise<User | null> {
  return requestOrContext instanceof Request
    ? getUserFromSession(requestOrContext)
    : getUserFromContext(requestOrContext.context);
}

/** Connexion obligatoire ; rôles autorisés en option. */
export async function requireAuth(request: Request, allowedRoles?: string[]): Promise<User> {
  const user = await getUserFromSession(request);
  if (!user) {
    const suite = new URL(request.url).pathname;
    throw redirect(`/login?redirectTo=${encodeURIComponent(suite)}`);
  }
  if (user.doitChangerMotDePasse && new URL(request.url).pathname !== PAGE_MOT_DE_PASSE) {
    throw redirect(PAGE_MOT_DE_PASSE);
  }
  if (allowedRoles?.length) {
    const autorises = allowedRoles.map((r) => r.toLowerCase());
    // « super_admin » des anciennes pages = administrateur.
    if (autorises.includes("super_admin")) autorises.push("admin");
    if (!autorises.includes(user.role)) {
      throw new Response("Accès refusé", { status: 403 });
    }
  }
  return user;
}

export async function requireUser(context: { context: AppLoadContext }): Promise<User> {
  const user = await getUserFromContext(context.context);
  if (!user) throw redirect("/login");
  if (user.doitChangerMotDePasse) throw redirect(PAGE_MOT_DE_PASSE);
  return user;
}

export function createSecureLoader<T>(
  loaderFn: (args: { request: Request; user: User }) => T | Promise<T>,
) {
  return async ({ request }: { request: Request }) => {
    const user = await requireAuth(request);
    return loaderFn({ request, user });
  };
}

export const createRatingSecureLoader = createSecureLoader;

export function createSecureAction<T>(
  actionFn: (args: { request: Request; user: User }) => T | Promise<T>,
) {
  return async ({ request }: { request: Request }) => {
    const user = await requireAuth(request);
    return actionFn({ request, user });
  };
}

// ---------------------------------------------------------------- permissions

export enum Permission {
  READ = "read",
  WRITE = "write",
  ADMIN = "admin",
  RATING = "rating",
  COURSES = "courses",
  HORSES = "horses",
  TOURNAMENTS = "tournaments",
  JOCKEYS = "jockeys",
  ANALYTICS = "analytics",
}

const PERMISSIONS: Record<Role, ReadonlySet<string>> = {
  member: new Set([Permission.READ]),
  operator: new Set([
    Permission.READ,
    Permission.WRITE,
    Permission.RATING,
    Permission.COURSES,
    Permission.HORSES,
    Permission.JOCKEYS,
    Permission.ANALYTICS,
  ]),
  admin: new Set(Object.values(Permission)),
};

export function hasPermission(user: User | null, permission: Permission | string): boolean {
  return !!user && PERMISSIONS[user.role].has(permission);
}

export async function requirePermission(
  request: Request,
  permission: Permission | string,
): Promise<User> {
  const user = await requireAuth(request);
  if (!hasPermission(user, permission)) throw new Response("Accès refusé", { status: 403 });
  return user;
}

// ---------------------------------------------------------------- connexion / déconnexion

/** Recopie les cookies posés par le backend vers la réponse au navigateur. */
function cookiesDuBackend(reponse: Response): Headers {
  const entetes = new Headers();
  // getSetCookie (Node 20+) garde chaque cookie séparé.
  const liste = (reponse.headers as Headers & { getSetCookie(): string[] }).getSetCookie();
  for (const c of liste) entetes.append("Set-Cookie", c);
  return entetes;
}

export type IssueConnexion =
  | { ok: true; user: User; headers: Headers }
  | { ok: false; raison: "identifiants" | "trop_de_tentatives" | "indisponible" };

/** Connexion via le backend ; renvoie les cookies de session à transmettre. */
export async function connecter(
  request: Request,
  email: string,
  password: string,
): Promise<IssueConnexion> {
  try {
    const reponse = await fetch(`${API_BASE_URL}/api/auth/login`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        accept: "application/json",
        ...enTetesVisiteur(request),
      },
      body: JSON.stringify({ email, password }),
      signal: AbortSignal.timeout(5000),
    });
    if (reponse.status === 401 || reponse.status === 400) return { ok: false, raison: "identifiants" };
    if (reponse.status === 429) return { ok: false, raison: "trop_de_tentatives" };
    if (!reponse.ok) return { ok: false, raison: "indisponible" };
    const user = versUser(((await reponse.json()) as { user?: unknown }).user);
    if (!user) return { ok: false, raison: "indisponible" };
    return { ok: true, user, headers: cookiesDuBackend(reponse) };
  } catch {
    return { ok: false, raison: "indisponible" };
  }
}

export type IssueChangement =
  | { ok: true; headers: Headers }
  | { ok: false; erreurs: string[] };

/**
 * Changement de son mot de passe. Le backend ferme les autres sessions du
 * compte et rouvre celle-ci : son nouveau cookie est recopié vers le
 * navigateur.
 */
export async function changerMotDePasse(
  request: Request,
  actuel: string,
  nouveau: string,
): Promise<IssueChangement> {
  try {
    const reponse = await fetch(`${API_BASE_URL}/api/auth/mot-de-passe`, {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json", ...enTetesVisiteur(request) },
      body: JSON.stringify({ actuel, nouveau }),
      signal: AbortSignal.timeout(5000),
    });
    if (reponse.ok) return { ok: true, headers: cookiesDuBackend(reponse) };
    if (reponse.status === 401) throw redirect(`/login?redirectTo=${PAGE_MOT_DE_PASSE}`);
    if (reponse.status === 429) return { ok: false, erreurs: ["Trop de tentatives. Réessayez dans quelques minutes."] };
    if (reponse.status === 400) {
      const corps = (await reponse.json().catch(() => ({}))) as { erreurs?: unknown; message?: unknown };
      const erreurs = Array.isArray(corps.erreurs) ? corps.erreurs.filter((e): e is string => typeof e === "string") : [];
      return { ok: false, erreurs: erreurs.length ? erreurs : ["Saisie refusée."] };
    }
  } catch (e) {
    if (e instanceof Response) throw e;
  }
  return { ok: false, erreurs: ["Service momentanément indisponible. Réessayez plus tard."] };
}

/** Déconnexion : détruit la session côté backend et efface le cookie. */
export async function logout(request: Request, redirectTo = "/login") {
  let headers = new Headers();
  try {
    const reponse = await fetch(`${API_BASE_URL}/api/auth/logout`, {
      method: "POST",
      headers: enTetesVisiteur(request),
      signal: AbortSignal.timeout(3000),
    });
    headers = cookiesDuBackend(reponse);
  } catch (error) {
    console.error("Déconnexion côté backend impossible :", error);
  }
  return redirect(redirectTo, { headers });
}

export async function isAuthenticated(request: Request): Promise<boolean> {
  return (await getUserFromSession(request)) !== null;
}

/** N'accepte qu'un chemin interne comme destination après connexion. */
export function destinationSure(valeur: string | null | undefined, defaut = "/dashboard"): string {
  if (!valeur || !valeur.startsWith("/") || valeur.startsWith("//") || valeur.startsWith("/\\")) return defaut;
  return valeur;
}
