#!/usr/bin/env node
// Répétition du transfert (étape 04D) sur le déploiement Convex de
// DÉVELOPPEMENT, avec l'ancienne base fictive : interruption simulée,
// reprise, rejeu sans doublon, puis rapprochement par identifiant, total et
// empreinte. Écrit un compte rendu Markdown (sans donnée personnelle).
//
//   CONVEX_DEPLOY_KEY=… node scripts/repetition-transfert.mjs [compte-rendu.md]
//
// Passe par `npx convex run` : la clé de déploiement suffit, aucune clé
// d'administration n'est manipulée. Sort en erreur au moindre écart.
import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { ancienneBaseFictive } from "./ancienne-base-fictive.mjs";
import { rapprocher, transferer } from "./transfert.mjs";

const sortie = process.argv[2] ?? "repetition-transfert.md";
if (!process.env.CONVEX_DEPLOY_KEY?.startsWith("dev:")) {
  console.error("CONVEX_DEPLOY_KEY de développement requise (préfixe dev:). Refus de viser un autre déploiement.");
  process.exit(2);
}

let appels = 0;
async function appeler(nom, args) {
  appels++;
  const sortieCli = execFileSync("npx", ["convex", "run", nom, JSON.stringify(args)], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "inherit"],
    maxBuffer: 64 * 1024 * 1024,
  }).trim();
  return sortieCli === "" ? null : JSON.parse(sortieCli);
}

const chrono = async (f) => {
  const debut = Date.now();
  const r = await f();
  return [r, Math.round((Date.now() - debut) / 100) / 10];
};
const total = (bilan, champ) => bilan.etapes.reduce((n, e) => n + (champ === "rejets" ? e.rejets.length : e[champ]), 0);

const source = ancienneBaseFictive();
const lignes = [];
const ecrire = (l = "") => { lignes.push(l); console.log(l); };
const echecs = [];

ecrire("## Répétition du transfert vers Convex (développement, données fictives)");
ecrire();
ecrire(`Source fictive : ${source.horses.length} chevaux, ${source.races.length} courses, ${source.race_entries.length} engagements, ${source.race_results.length} résultats.`);
ecrire();

const [interrompu, t1] = await chrono(() => transferer(appeler, source, { arretApres: 3, journal: console.error }));
if (!interrompu.interrompu) echecs.push("l'interruption simulée n'a pas eu lieu");
ecrire(`1. Transfert interrompu volontairement après ${interrompu.lotsEnvoyes} lots (${t1} s).`);

const [reprise, t2] = await chrono(() => transferer(appeler, source, { journal: console.error }));
ecrire(`2. Reprise complète : ${total(reprise, "crees")} créations, ${total(reprise, "misAJour")} mises à jour, ${total(reprise, "rejets")} rejets, ${reprise.lotsEnvoyes} lots (${t2} s).`);
if (total(reprise, "rejets") > 0) echecs.push(`${total(reprise, "rejets")} rejets : ${JSON.stringify(reprise.etapes.flatMap((e) => e.rejets).slice(0, 5))}`);

const [rejeu, t3] = await chrono(() => transferer(appeler, source, { journal: console.error }));
ecrire(`3. Rejeu complet : ${total(rejeu, "crees")} création (attendu 0), ${total(rejeu, "misAJour")} mises à jour (${t3} s).`);
if (total(rejeu, "crees") !== 0) echecs.push("le rejeu a créé des documents : import non idempotent");

const [rapport, t4] = await chrono(() => rapprocher(appeler, source));
ecrire(`4. Rapprochement (${t4} s) :`);
ecrire();
ecrire("| Table | Source | Convex | Manquants | En trop | Différents | Empreinte |");
ecrire("|---|---|---|---|---|---|---|");
for (const t of rapport.tables) {
  const ok = t.empreinteSource === t.empreinteConvex;
  ecrire(`| ${t.table} | ${t.source} | ${t.convex} | ${t.manquants} | ${t.enTrop} | ${t.differents} | ${ok ? "identique" : "**différente**"} \`${t.empreinteConvex.slice(0, 12)}\` |`);
}
if (!rapport.conforme) echecs.push("rapprochement non conforme");
ecrire();
ecrire(`${appels} appels à Convex.`);
ecrire(echecs.length === 0 ? "**Conforme.**" : `**Non conforme** : ${echecs.join(" ; ")}`);
writeFileSync(sortie, lignes.join("\n") + "\n");
process.exit(echecs.length === 0 ? 0 : 1);
