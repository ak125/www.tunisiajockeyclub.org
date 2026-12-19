import { describe, expect, it, vi } from "vitest";
import {
  adresseDuSite,
  construirePlanXml,
  construireRobots,
  lirePlanDuSite,
  type PlanDuSite,
} from "./plan-du-site.server";

const plan: PlanDuSite = {
  courses: [{ id: "c1", modifie: "2026-12-19" }],
  chevaux: [{ id: "h&1", modifie: null }],
  jockeys: [{ id: "j1", modifie: null }],
  entraineurs: [{ id: "t1", modifie: null }],
};

const json = (corps: unknown, status = 200) =>
  vi.fn(async () => new Response(JSON.stringify(corps), { status })) as unknown as typeof fetch;

describe("adresseDuSite", () => {
  const req = new Request("http://interne:3000/sitemap.xml");
  it("prend SITE_URL quand elle est définie, sans barre finale", () => {
    expect(adresseDuSite(req, "https://www.exemple.com/")).toBe("https://www.exemple.com");
  });
  it("sinon l'origine de la requête", () => {
    expect(adresseDuSite(req, "")).toBe("http://interne:3000");
    expect(adresseDuSite(req, undefined)).toBe("http://interne:3000");
  });
});

describe("construirePlanXml", () => {
  const xml = construirePlanXml("https://www.exemple.com", plan);
  it("liste les pages fixes et chaque fiche réelle", () => {
    for (const chemin of ["/", "/courses", "/mentions-legales", "/races/c1", "/jockey/j1", "/trainer/t1"]) {
      expect(xml).toContain(`<loc>https://www.exemple.com${chemin}</loc>`);
    }
  });
  it("encode les identifiants et échappe le XML", () => {
    expect(xml).toContain("<loc>https://www.exemple.com/horse/h%261</loc>");
    expect(xml).not.toMatch(/&(?!amp;|lt;|gt;|quot;|apos;)/);
  });
  it("ne met une date que lorsqu'elle est connue", () => {
    expect(xml).toContain("<lastmod>2026-12-19</lastmod>");
    expect(xml.match(/<lastmod>/g)).toHaveLength(1);
  });
  it("ne cite aucun espace privé", () => {
    expect(xml).not.toMatch(/\/(admin|dashboard|login|mot-de-passe)/);
  });
});

describe("construireRobots", () => {
  const robots = construireRobots("https://www.exemple.com");
  it("ferme les espaces privés et l'API", () => {
    for (const c of ["/admin", "/dashboard", "/mot-de-passe", "/login", "/api/"]) {
      expect(robots).toContain(`Disallow: ${c}\n`);
    }
  });
  it("indique le plan du site sur la bonne adresse", () => {
    expect(robots).toContain("Sitemap: https://www.exemple.com/sitemap.xml");
  });
});

describe("lirePlanDuSite", () => {
  const apiUrl = "http://api.test";
  it("renvoie le plan de l'API", async () => {
    await expect(lirePlanDuSite({ fetch: json(plan), apiUrl })).resolves.toEqual(plan);
  });
  it.each([
    ["une erreur de l'API", json({}, 500)],
    ["une réponse incomplète", json({ courses: [] })],
    ["une entrée mal formée", json({ ...plan, chevaux: [{ id: 3 }] })],
    ["une panne réseau", vi.fn(async () => { throw new TypeError("refusé"); }) as unknown as typeof fetch],
  ])("répond 503 sur %s, sans plan partiel", async (_cas, f) => {
    const erreur = await lirePlanDuSite({ fetch: f, apiUrl }).catch((e: unknown) => e);
    expect(erreur).toBeInstanceOf(Response);
    expect((erreur as Response).status).toBe(503);
    expect((erreur as Response).headers.get("Retry-After")).toBe("3600");
  });
});
