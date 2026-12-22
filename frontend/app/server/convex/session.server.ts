/**
 * Session Convex Auth côté serveur du site (étape M2).
 *
 * Les jetons vivent dans deux cookies httpOnly posés par Convex Auth : le
 * jeton d'accès (court) et le jeton de rafraîchissement (tourne à chaque
 * usage). Un middleware de la route racine crée une session par requête,
 * la rend disponible aux loaders et aux actions par le contexte, puis
 * recopie les cookies modifiés (rafraîchissement, connexion, déconnexion)
 * sur la réponse, quelle qu'elle soit (page, données, redirection).
 */
import {
  AUTH_REFRESH_COOKIE,
  clearAuthCookies,
  httpCookies,
  ServerAuthSession,
  type AuthCookieOptions,
  type HttpCookies,
} from "@convex-dev/auth/ssr";
import { api } from "@fafa/convex/convex/_generated/api";
import { ConvexHttpClient } from "convex/browser";
import  { type FunctionReturnType } from "convex/server";
import { createContext, type MiddlewareFunction, type RouterContextProvider } from "react-router";

export type Moi = NonNullable<FunctionReturnType<typeof api.comptes.moi>>;

export function urlConvex(env: NodeJS.ProcessEnv = process.env): string {
  const url = env.CONVEX_URL;
  if (!url) throw new Response("Service momentanément indisponible", { status: 503 });
  return url;
}

/**
 * Cookies « Secure » dès que la requête est en HTTPS. Derrière le proxy
 * HTTPS de production, le serveur web fait confiance à X-Forwarded-Proto (trust proxy) :
 * l'adresse de la requête est alors en https.
 */
export function optionsCookies(request: Request): AuthCookieOptions {
  return { secure: new URL(request.url).protocol === "https:" };
}

export class SessionConvex {
  readonly #url: string;
  readonly #cookies: HttpCookies;
  readonly #session: ServerAuthSession;
  readonly #options: AuthCookieOptions;
  #jeton: Promise<string | null> | undefined;
  #moi: Promise<Moi | null> | undefined;

  constructor(request: Request, url: string) {
    this.#url = url;
    this.#cookies = httpCookies(request);
    this.#options = optionsCookies(request);
    const anonyme = new ConvexHttpClient(url);
    this.#session = new ServerAuthSession({
      cookies: this.#cookies,
      cookieOptions: this.#options,
      refreshSession: (refreshToken) => anonyme.mutation(api.auth.refreshSession, { refreshToken }),
    });
  }

  /** Jeton d'accès valide (rafraîchi si besoin), ou null pour un visiteur. Une fois par requête. */
  jeton(): Promise<string | null> {
    this.#jeton ??= this.#session.getToken().catch((e: unknown) => {
      console.error("Rafraîchissement de session impossible :", e);
      return null;
    });
    return this.#jeton;
  }

  /** Client Convex au nom du visiteur (anonyme s'il n'est pas connecté). */
  async client(): Promise<ConvexHttpClient> {
    const client = new ConvexHttpClient(this.#url);
    const jeton = await this.jeton();
    if (jeton) client.setAuth(jeton);
    return client;
  }

  /** Le compte connecté, ou null. Une seule lecture par requête. */
  moi(): Promise<Moi | null> {
    this.#moi ??= (async () => {
      if ((await this.jeton()) === null) return null;
      return await (await this.client()).query(api.comptes.moi, {});
    })();
    return this.#moi;
  }

  /** Connexion : en cas de succès, les cookies sont posés sur la réponse. */
  async connecter(identifiant: string, motDePasse: string) {
    const client = new ConvexHttpClient(this.#url);
    const r = await client.mutation(api.auth.signInWithUsernamePassword, {
      username: identifiant.trim().toLowerCase(),
      password: motDePasse,
    });
    if (r.status !== "complete") return { ok: false as const, erreur: r.userError.error };
    await this.#session.setTokens(r.tokens);
    this.#jeton = Promise.resolve(r.tokens.accessToken);
    this.#moi = undefined;
    return { ok: true as const };
  }

  /** Déconnexion : ferme la session côté Convex et efface les cookies. */
  async deconnecter() {
    const refreshToken = (await this.#cookies.get(AUTH_REFRESH_COOKIE)) ?? null;
    if (refreshToken !== null) {
      try {
        await new ConvexHttpClient(this.#url).mutation(api.auth.signOut, { refreshToken });
      } catch (e) {
        // Session déjà fermée ou expirée : les cookies sont effacés quand même.
        console.error("Fermeture de session Convex impossible :", e);
      }
    }
    await clearAuthCookies(this.#cookies, this.#options);
    this.#jeton = Promise.resolve(null);
    this.#moi = Promise.resolve(null);
  }

  /** Recopie les cookies modifiés pendant la requête. */
  appliquer(headers: Headers) {
    this.#cookies.applyTo(headers);
  }
}

export const sessionContexte = createContext<SessionConvex | null>(null);

/** Middleware de la route racine : une session par requête, cookies recopiés sur la réponse. */
export const middlewareSession: MiddlewareFunction<Response> = async ({ request, context }, next) => {
  const url = process.env.CONVEX_URL;
  const session = url ? new SessionConvex(request, url) : null;
  context.set(sessionContexte, session);
  const reponse = await next();
  session?.appliquer(reponse.headers);
  return reponse;
};

/** La session de la requête ; sans CONVEX_URL, le service est indisponible. */
export function sessionDe(context: Readonly<RouterContextProvider>): SessionConvex {
  const session = context.get(sessionContexte);
  if (session === null) throw new Response("Service momentanément indisponible", { status: 503 });
  return session;
}
