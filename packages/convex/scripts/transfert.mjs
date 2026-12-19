// Transfert de l'ancienne base vers Convex, par lots, reprenable, puis
// rapprochement (étape 04D). Module sans dépendance au transport : `appeler`
// exécute une fonction Convex interne (CLI `convex run` en CI, convex-test
// dans les tests).
import { createHash } from "node:crypto";
import { preparerLots } from "./lire-sauvegarde.mjs";

export const TAILLE_LOT = 100;

/**
 * Découpe une étape en lots. Les résultats d'une même course restent dans le
 * même lot : le contrôle du classement se fait course par course, sur toute
 * l'arrivée.
 */
export function decouper(etape, lignes, taille = TAILLE_LOT) {
  if (etape !== "resultats") {
    const lots = [];
    for (let i = 0; i < lignes.length; i += taille) lots.push(lignes.slice(i, i + taille));
    return lots;
  }
  const parCourse = new Map();
  for (const r of lignes) {
    const cle = String(r.race_id);
    if (!parCourse.has(cle)) parCourse.set(cle, []);
    parCourse.get(cle).push(r);
  }
  const lots = [];
  let courant = [];
  for (const arrivee of parCourse.values()) {
    if (courant.length > 0 && courant.length + arrivee.length > taille) {
      lots.push(courant);
      courant = [];
    }
    courant.push(...arrivee);
  }
  if (courant.length > 0) lots.push(courant);
  return lots;
}

/**
 * Envoie tous les lots. `arretApres` simule une interruption après N lots
 * (répétition de reprise) : le transfert s'arrête proprement, et le relancer
 * reprend sans doublon, chaque lot étant rejouable.
 */
/**
 * @typedef {{ ancienId: string, motif: string }} Rejet
 * @typedef {{ etape: string, lues: number, crees: number, misAJour: number, rejets: Rejet[] }} BilanEtape
 * @typedef {{ lotsEnvoyes: number, interrompu: boolean, etapes: BilanEtape[] }} BilanTransfert
 * @typedef {(nom: string, args: Record<string, unknown>) => Promise<any>} Appeler
 */

/**
 * @param {Appeler} appeler
 * @param {any} tables
 * @param {{ arretApres?: number, journal?: (message: string) => void }} [options]
 * @returns {Promise<BilanTransfert>}
 */
export async function transferer(appeler, tables, { arretApres = Infinity, journal = () => {} } = {}) {
  /** @type {BilanTransfert} */
  const bilan = { lotsEnvoyes: 0, interrompu: false, etapes: [] };
  for (const [etape, lignes] of preparerLots(tables)) {
    /** @type {BilanEtape} */
    const b = { etape, lues: lignes.length, crees: 0, misAJour: 0, rejets: [] };
    bilan.etapes.push(b);
    for (const lot of decouper(etape, lignes)) {
      if (bilan.lotsEnvoyes >= arretApres) {
        bilan.interrompu = true;
        journal(`Interruption simulée après ${bilan.lotsEnvoyes} lots (étape ${etape}).`);
        return bilan;
      }
      const r = await appeler(`importation:${etape}`, { lignes: lot });
      b.crees += r.crees;
      b.misAJour += r.misAJour;
      b.rejets.push(...r.rejets);
      bilan.lotsEnvoyes++;
    }
    journal(`${etape} : ${b.lues} lues, ${b.crees} créées, ${b.misAJour} mises à jour, ${b.rejets.length} rejets`);
  }
  return bilan;
}

const champs = (...valeurs) => valeurs.map((c) => (c === undefined || c === null ? "" : String(c))).join("|");
const entier = (x) => (x === undefined || x === null || x === "" ? undefined : String(Math.round(Number(x))));

/** Relevé attendu, calculé sur la source, au format de `rapprochement:releve`. */
export function releveSource(tables) {
  const roles = [
    ["jockey", tables.jockeys ?? [], (r) => r.license_number],
    ["entraineur", tables.trainers ?? [], (r) => r.license_number],
    ["proprietaire", tables.owners ?? [], (r) => r.registration_number],
  ];
  const licence = (role, r, numero) => champs(`${role}:${r.id}`, numero ?? `ANCIEN-${role}-${String(r.id).slice(0, 8)}`);
  return {
    hippodromes: (tables.racecourses ?? []).map((r) => champs(r.id, r.code)),
    licences: roles.flatMap(([role, lignes, numero]) => lignes.map((r) => licence(role, r, numero(r)))),
    chevaux: (tables.horses ?? []).map((r) => champs(r.id, r.registration_number)),
    courses: (tables.races ?? []).map((r) => champs(r.id, entier(r.race_number), entier(r.distance_meters))),
    engagements: (tables.race_entries ?? []).map((r) => champs(r.id, entier(r.cloth_number), r.scratched === true)),
    resultats: (tables.race_results ?? []).map((r) => champs(r.id, entier(r.position), r.disqualified === true)),
  };
}

/** Relevé lu dans Convex, page par page. */
export async function releveConvex(appeler, table) {
  const lignes = [];
  let cursor = null;
  for (;;) {
    const page = await appeler("rapprochement:releve", { table, paginationOpts: { numItems: 200, cursor } });
    lignes.push(...page.lignes);
    if (page.isDone) return lignes;
    cursor = page.continueCursor;
  }
}

const empreinte = (lignes) => createHash("sha256").update([...lignes].sort().join("\n")).digest("hex");

/**
 * Rapprochement par identifiant, total et empreinte normalisée, table par
 * table. Le relevé Convex couvre tout le déploiement : seules les données
 * importées (porteuses d'un identifiant de l'ancienne base) y figurent.
 */
export async function rapprocher(appeler, tables) {
  const attendu = releveSource(tables);
  const tablesRapport = [];
  for (const [table, lignesSource] of Object.entries(attendu)) {
    const source = lignesSource;
    const convex = await releveConvex(appeler, table);
    const cles = (ls) => new Set(ls.map((l) => l.split("|")[0]));
    const cs = cles(source);
    const cc = cles(convex);
    const sConvex = new Set(convex);
    tablesRapport.push({
      table,
      source: source.length,
      convex: convex.length,
      manquants: [...cs].filter((c) => !cc.has(c)).length,
      enTrop: [...cc].filter((c) => !cs.has(c)).length,
      differents: source.filter((l) => cc.has(l.split("|")[0]) && !sConvex.has(l)).length,
      empreinteSource: empreinte(source),
      empreinteConvex: empreinte(convex),
    });
  }
  const conforme = tablesRapport.every((t) => t.empreinteSource === t.empreinteConvex);
  return { conforme, tables: tablesRapport };
}
