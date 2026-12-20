#!/usr/bin/env node
// Importe la sauvegarde de l'ancienne base dans un déploiement Convex.
//
//   CONVEX_URL=… CONVEX_ADMIN_KEY=… node scripts/importer-sauvegarde.mjs <dossier-sauvegarde> [rapport.json]
//
// Rejouable : relancer le script met à jour les documents déjà importés.
// Le rapport (totaux, créations, mises à jour, rejets) ne contient aucune
// donnée personnelle. Ne jamais commiter la sauvegarde elle-même.
import { writeFileSync } from "node:fs";
import { ConvexHttpClient } from "convex/browser";
import { makeFunctionReference } from "convex/server";
import { NON_REPRISES, lireSauvegarde, preparerLots } from "./lire-sauvegarde.mjs";
import { decouper } from "./transfert.mjs";

const [dossier, sortie = "rapport-import.json"] = process.argv.slice(2);
const { CONVEX_URL, CONVEX_ADMIN_KEY } = process.env;
if (!dossier || !CONVEX_URL || !CONVEX_ADMIN_KEY) {
  console.error("Usage : CONVEX_URL=… CONVEX_ADMIN_KEY=… node scripts/importer-sauvegarde.mjs <dossier> [rapport.json]");
  process.exit(2);
}

const client = new ConvexHttpClient(CONVEX_URL);
client.setAdminAuth(CONVEX_ADMIN_KEY);

const tables = lireSauvegarde(dossier);
const rapport = { date: new Date().toISOString(), etapes: [], nonReprises: {} };
for (const t of NON_REPRISES) if (tables[t]) rapport.nonReprises[t] = tables[t].length;

for (const [etape, lignes] of preparerLots(tables)) {
  const bilan = { etape, lues: lignes.length, crees: 0, misAJour: 0, rejets: [] };
  // Une arrivée n'est jamais coupée entre deux lots (contrôle du classement par course).
  for (const lot of decouper(etape, lignes)) {
    const r = await client.mutation(makeFunctionReference(`importation:${etape}`), { lignes: lot });
    bilan.crees += r.crees;
    bilan.misAJour += r.misAJour;
    bilan.rejets.push(...r.rejets);
  }
  rapport.etapes.push(bilan);
  console.log(`${etape} : ${bilan.lues} lues, ${bilan.crees} créées, ${bilan.misAJour} mises à jour, ${bilan.rejets.length} rejets`);
}
writeFileSync(sortie, JSON.stringify(rapport, null, 2));
console.log(`Rapport : ${sortie}`);
