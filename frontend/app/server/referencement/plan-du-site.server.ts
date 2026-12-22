/**
 * Référencement : plan du site (sitemap.xml) et consignes aux robots
 * (robots.txt), construits à partir des données réelles de la base (Convex).
 */
import { api } from "@fafa/convex/convex/_generated/api";
import { Effect } from "effect";
import {
  dependancesConvexParDefaut,
  type DependancesConvex,
  lireConvex,
} from "~/server/lecture/lecture-convex.server";

export type EntreePlan = { id: string; modifie: string | null };
export type PlanDuSite = {
  courses: EntreePlan[];
  chevaux: EntreePlan[];
  jockeys: EntreePlan[];
  entraineurs: EntreePlan[];
};

/** Pages fixes publiques. */
export const PAGES_FIXES = ["/", "/courses", "/mentions-legales"] as const;

/** Espaces privés ou sans intérêt pour un moteur de recherche. */
export const CHEMINS_INTERDITS = [
  "/admin",
  "/dashboard",
  "/mot-de-passe",
  "/login",
  "/logout",
  "/api/",
] as const;

/**
 * Adresse publique du site : SITE_URL si elle est définie (derrière un
 * reverse proxy), sinon l'origine de la requête. Jamais de barre finale.
 */
export function adresseDuSite(request: Request, siteUrl = process.env.SITE_URL): string {
  const brute = siteUrl?.trim();
  if (brute) {
    const url = new URL(brute);
    return url.origin;
  }
  return new URL(request.url).origin;
}

const echapper = (texte: string) =>
  texte
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");

function entree(base: string, chemin: string, modifie?: string | null): string {
  const loc = `    <loc>${echapper(base + chemin)}</loc>`;
  const date = modifie ? `\n    <lastmod>${echapper(modifie)}</lastmod>` : "";
  return `  <url>\n${loc}${date}\n  </url>`;
}

export function construirePlanXml(base: string, plan: PlanDuSite): string {
  const morceaux = [
    ...PAGES_FIXES.map((c) => entree(base, c)),
    ...plan.courses.map((e) => entree(base, `/races/${encodeURIComponent(e.id)}`, e.modifie)),
    ...plan.chevaux.map((e) => entree(base, `/horse/${encodeURIComponent(e.id)}`, e.modifie)),
    ...plan.jockeys.map((e) => entree(base, `/jockey/${encodeURIComponent(e.id)}`, e.modifie)),
    ...plan.entraineurs.map((e) => entree(base, `/trainer/${encodeURIComponent(e.id)}`, e.modifie)),
  ];
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...morceaux,
    "</urlset>",
    "",
  ].join("\n");
}

export function construireRobots(base: string): string {
  return [
    "User-agent: *",
    ...CHEMINS_INTERDITS.map((c) => `Disallow: ${c}`),
    "",
    `Sitemap: ${base}/sitemap.xml`,
    "",
  ].join("\n");
}

/**
 * Lit le plan dans Convex. Panne, délai ou réponse illisible : 503 (les
 * robots réessaient), jamais de plan partiel ou inventé.
 */
export async function lirePlanDuSite(d: DependancesConvex = dependancesConvexParDefaut()): Promise<PlanDuSite> {
  const r = await Effect.runPromise(Effect.result(lireConvex(api.publiques.planDuSite, {}, "plan du site", d)));
  if (r._tag === "Failure") {
    console.error(`Plan du site : ${r.failure._tag}`);
    throw new Response("Plan du site momentanément indisponible", {
      status: 503,
      headers: { "Retry-After": "3600" },
    });
  }
  return r.success;
}
