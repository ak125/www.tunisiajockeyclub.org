import type { TableNames } from "./_generated/dataModel";
import { query, type QueryCtx } from "./_generated/server";
import { exigerRole } from "./lib/acces";

/** Plafond de comptage : au-delà, la page affiche « 5 000+ » plutôt que de tout lire. */
export const PLAFOND = 5000;

async function compter(ctx: QueryCtx, table: TableNames): Promise<number> {
  let n = 0;
  for await (const _ of ctx.db.query(table)) {
    if (++n >= PLAFOND) break;
  }
  return n;
}

/**
 * Volumes de la base pour « Mon espace » (opérateurs et administrateurs).
 * Rien d'autre que des comptages : aucune donnée personnelle.
 */
export const apercu = query({
  args: {},
  handler: async (ctx) => {
    await exigerRole(ctx, ["operateur", "administrateur"]);
    const [chevaux, licences, hippodromes, courses, partants, comptes] = await Promise.all([
      compter(ctx, "chevaux"),
      compter(ctx, "licences"),
      compter(ctx, "hippodromes"),
      compter(ctx, "courses"),
      compter(ctx, "partants"),
      compter(ctx, "profils"),
    ]);
    return { chevaux, licences, hippodromes, courses, partants, comptes, plafond: PLAFOND };
  },
});
