import  { type ConvexHttpClient } from "convex/browser";
import { redirect, type RouterContextProvider } from "react-router";
import { messageErreur } from "~/shared/erreurs";
import { codeErreur, PAGE_MOT_DE_PASSE } from "~/utils/auth.server";
import { sessionDe } from "./session.server";

type Args = { request: Request; context: Readonly<RouterContextProvider> };

/** Résultat d'une écriture : refus métier lisible ou succès. */
export type ResultatEcriture<T> = { ok: true; donnees: T } | { ok: false; erreurs: string[] };

/** Erreurs d'accès communes aux lectures et aux écritures ; null si c'est un refus métier. */
function erreurAcces(e: unknown, request: Request): Response | null {
  const code = codeErreur(e);
  if (code === "NON_CONNECTE" || code === "COMPTE_DESACTIVE") {
    return redirect(`/login?redirectTo=${encodeURIComponent(new URL(request.url).pathname)}`);
  }
  if (code === "MOT_DE_PASSE_A_CHANGER") return redirect(PAGE_MOT_DE_PASSE);
  if (code === "INTERDIT") return new Response("Accès refusé", { status: 403 });
  if (code === null) {
    console.error("Appel Convex en échec :", e);
    return new Response("Service momentanément indisponible", { status: 503 });
  }
  return null;
}

/**
 * Lecture Convex au nom du visiteur. Session absente : connexion ; rôle
 * refusé : 403 ; panne : 503, jamais de données de secours.
 */
export async function lire<T>(args: Args, f: (client: ConvexHttpClient) => Promise<T>): Promise<T> {
  const client = await sessionDe(args.context).client();
  try {
    return await f(client);
  } catch (e) {
    throw erreurAcces(e, args.request) ?? new Response(messageErreur(codeErreur(e)), { status: 400 });
  }
}

/**
 * Écriture Convex au nom du visiteur. Un refus métier (ConvexError) revient
 * avec son message pour le formulaire ; une écriture n'est jamais rejouée.
 */
export async function ecrire<T>(args: Args, f: (client: ConvexHttpClient) => Promise<T>): Promise<ResultatEcriture<T>> {
  const client = await sessionDe(args.context).client();
  try {
    return { ok: true, donnees: await f(client) };
  } catch (e) {
    const acces = erreurAcces(e, args.request);
    if (acces) throw acces;
    return { ok: false, erreurs: [messageErreur(codeErreur(e), (e as { data?: Record<string, unknown> }).data)] };
  }
}
