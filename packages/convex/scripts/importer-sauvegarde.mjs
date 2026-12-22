#!/usr/bin/env node
// Importe la sauvegarde de l'ancienne base (export Supabase du 18/12/2026)
// dans le déploiement Convex de PRODUCTION, puis rapproche table par table.
//
//   cd packages/convex
//   CONVEX_DEPLOY_KEY=prod:… node scripts/importer-sauvegarde.mjs <dossier-sauvegarde> [rapport.md]
//
// Même code que la répétition jouée en CI à chaque déploiement de
// développement (scripts/repetition-transfert.mjs) : lots rejouables, sans
// doublon, puis rapprochement par identifiant et empreinte. Passe par
// `npx convex run` : la clé de déploiement suffit.
//
// Garde-fous :
// - refuse toute clé qui n'est pas de production : les données réelles
//   (personnelles) ne vont jamais sur le déploiement de développement ;
// - le rapport ne contient que des totaux et des empreintes, aucune donnée ;
// - la sauvegarde ne se commite jamais.
import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { NON_REPRISES, lireSauvegarde } from "./lire-sauvegarde.mjs";
import { rapprocher, transferer } from "./transfert.mjs";

const [dossier, sortie = "rapport-import.md"] = process.argv.slice(2);
if (!dossier) {
  console.error("Usage : CONVEX_DEPLOY_KEY=prod:… node scripts/importer-sauvegarde.mjs <dossier-sauvegarde> [rapport.md]");
  process.exit(2);
}
if (!process.env.CONVEX_DEPLOY_KEY?.startsWith("prod:")) {
  console.error("CONVEX_DEPLOY_KEY de production requise (préfixe prod:). Les données réelles ne vont jamais ailleurs.");
  process.exit(2);
}

function appeler(nom, args) {
  const sortieCli = execFileSync("npx", ["convex", "run", nom, JSON.stringify(args)], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "inherit"],
    maxBuffer: 64 * 1024 * 1024,
  }).trim();
  return Promise.resolve(sortieCli === "" ? null : JSON.parse(sortieCli));
}

const tables = lireSauvegarde(dossier);
const lignes = [];
const ecrire = (l = "") => { lignes.push(l); console.log(l); };
ecrire(`## Import des données réelles (${new Date().toISOString()})`);
ecrire();
const nonReprises = NON_REPRISES.filter((t) => tables[t]).map((t) => `${t} (${tables[t].length})`);
if (nonReprises.length) ecrire(`Tables volontairement non reprises : ${nonReprises.join(", ")}.`);
ecrire();

const bilan = await transferer(appeler, tables, { journal: console.error });
ecrire("| Étape | Lues | Créées | Mises à jour | Rejets |");
ecrire("|---|---|---|---|---|");
for (const e of bilan.etapes) ecrire(`| ${e.etape} | ${e.lues} | ${e.crees} | ${e.misAJour} | ${e.rejets.length} |`);
const rejets = bilan.etapes.flatMap((e) => e.rejets.map((r) => ({ etape: e.etape, ...r })));
ecrire();

const rapport = await rapprocher(appeler, tables);
ecrire("| Table | Source | Convex | Manquants | En trop | Différents | Empreinte |");
ecrire("|---|---|---|---|---|---|---|");
for (const t of rapport.tables) {
  const ok = t.empreinteSource === t.empreinteConvex;
  ecrire(`| ${t.table} | ${t.source} | ${t.convex} | ${t.manquants} | ${t.enTrop} | ${t.differents} | ${ok ? "identique" : "**différente**"} |`);
}
ecrire();
// Les rejets ne citent que l'identifiant source et le motif, jamais un nom.
if (rejets.length) {
  ecrire(`${rejets.length} remarque(s) ou rejet(s) (identifiant de l'ancienne base et motif) :`);
  for (const r of rejets) ecrire(`- ${r.etape} ${r.ancienId} : ${r.motif}`);
  ecrire();
}
const conforme = rapport.conforme;
ecrire(conforme ? "**Conforme.**" : "**Non conforme** : voir les écarts ci-dessus. Relancer après correction ne crée aucun doublon.");
writeFileSync(sortie, lignes.join("\n") + "\n");
process.exit(conforme ? 0 : 1);
