/**
 * Référencement : plan du site (sitemap.xml) et consignes aux robots
 * (robots.txt), construits à partir des données réelles de la base.
 */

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

const estListe = (v: unknown): v is EntreePlan[] =>
  Array.isArray(v) &&
  v.every(
    (e) =>
      typeof e === "object" &&
      e !== null &&
      typeof (e as EntreePlan).id === "string" &&
      ((e as EntreePlan).modifie === null || typeof (e as EntreePlan).modifie === "string"),
  );

/**
 * Lit le plan auprès de l'API. Panne, délai ou réponse illisible : 503
 * (les robots réessaient), jamais de plan partiel ou inventé.
 */
export async function lirePlanDuSite(
  dependances: { fetch?: typeof fetch; apiUrl?: string } = {},
): Promise<PlanDuSite> {
  const base = dependances.apiUrl ?? (process.env.API_URL_INTERNE || "http://localhost:3000");
  const indisponible = () =>
    new Response("Plan du site momentanément indisponible", {
      status: 503,
      headers: { "Retry-After": "3600" },
    });
  let reponse: Response;
  try {
    reponse = await (dependances.fetch ?? fetch)(new URL("/api/plan-du-site", base), {
      headers: { accept: "application/json" },
      signal: AbortSignal.timeout(5000),
    });
  } catch {
    throw indisponible();
  }
  if (!reponse.ok) throw indisponible();
  let corps: unknown;
  try {
    corps = await reponse.json();
  } catch {
    throw indisponible();
  }
  const p = corps as Partial<PlanDuSite> | null;
  if (
    !p ||
    !estListe(p.courses) ||
    !estListe(p.chevaux) ||
    !estListe(p.jockeys) ||
    !estListe(p.entraineurs)
  ) {
    throw indisponible();
  }
  return {
    courses: p.courses,
    chevaux: p.chevaux,
    jockeys: p.jockeys,
    entraineurs: p.entraineurs,
  };
}
