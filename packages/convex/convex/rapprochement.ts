import { paginationOptsValidator } from "convex/server";
import { v } from "convex/values";
import { internalQuery } from "./_generated/server";

/**
 * Relevé normalisé des documents importés, pour le rapprochement avec la
 * source (étape 04D). Fonction interne : appelable seulement avec la clé du
 * déploiement. Chaque ligne = clé de l'ancienne base + champs comparés, au
 * même format que `releveSource` (scripts/transfert.mjs).
 */
const TABLES = ["hippodromes", "licences", "chevaux", "courses", "engagements", "resultats"] as const;
export type TableRapprochee = (typeof TABLES)[number];

export const releve = internalQuery({
  args: {
    table: v.union(...TABLES.map((t) => v.literal(t))),
    paginationOpts: paginationOptsValidator,
  },
  handler: async (ctx, { table, paginationOpts }) => {
    const lignes: string[] = [];
    const ligne = (...champs: unknown[]) => lignes.push(champs.map((c) => (c === undefined || c === null ? "" : String(c))).join("|"));

    if (table === "engagements" || table === "resultats") {
      const page = await ctx.db.query("partants").paginate(paginationOpts);
      for (const p of page.page) {
        if (table === "engagements" && p.ancienEngagementId) ligne(p.ancienEngagementId, p.dossard, p.statut === "non_partant");
        if (table === "resultats" && p.ancienResultatId) ligne(p.ancienResultatId, p.placeArrivee, p.statut === "disqualifie");
      }
      return { lignes, isDone: page.isDone, continueCursor: page.continueCursor };
    }

    const page = await ctx.db.query(table).paginate(paginationOpts);
    for (const d of page.page) {
      if (!d.ancienId) continue;
      if (table === "hippodromes") {
        const h = d as { ancienId: string; code: string };
        ligne(h.ancienId, h.code);
      } else if (table === "licences") {
        const l = d as { ancienId: string; numero: string; type: string };
        ligne(l.ancienId, l.numero);
      } else if (table === "chevaux") {
        const c = d as { ancienId: string; immatriculation: string };
        ligne(c.ancienId, c.immatriculation);
      } else {
        const c = d as { ancienId: string; numero: number; distanceM: number };
        ligne(c.ancienId, c.numero, c.distanceM);
      }
    }
    return { lignes, isDone: page.isDone, continueCursor: page.continueCursor };
  },
});
