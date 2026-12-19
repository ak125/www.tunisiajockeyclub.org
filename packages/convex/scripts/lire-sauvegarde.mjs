// Lecture de la sauvegarde de l'ancienne base (dossier tjc-backup-AAAAMMJJ).
// Ne garde des comptes que le prénom et le nom : e-mails, téléphones et mots
// de passe ne sortent pas de ce fichier.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

export function lireSauvegarde(dossier) {
  const tables = {};
  for (const f of readdirSync(dossier).filter((n) => /^part\d+\.json$/.test(n)).sort()) {
    Object.assign(tables, JSON.parse(readFileSync(join(dossier, f), "utf8")));
  }
  return tables;
}

/** Lots dans l'ordre des dépendances, au format attendu par convex/importation.ts. */
export function preparerLots(tables) {
  const noms = new Map((tables.users ?? []).map((u) => [u.id, { prenom: u.first_name ?? undefined, nom: u.last_name ?? undefined }]));
  const personne = (role, r, extra) => ({
    role,
    ancienId: r.id,
    ancienUserId: r.user_id ?? undefined,
    ...(r.user_id ? noms.get(r.user_id) : {}),
    actif: r.is_active !== false,
    ...extra,
  });
  const sansVide = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== null));
  return [
    ["hippodromes", tables.racecourses ?? []],
    [
      "personnes",
      [
        ...(tables.jockeys ?? []).map((r) => personne("jockey", r, { numeroLicence: r.license_number })),
        ...(tables.trainers ?? []).map((r) => personne("entraineur", r, { numeroLicence: r.license_number })),
        ...(tables.owners ?? []).map((r) =>
          personne("proprietaire", r, { numeroLicence: r.registration_number, ecurie: r.stable_name, couleurs: r.colors_description }),
        ),
      ].map(sansVide),
    ],
    ["chevaux", tables.horses ?? []],
    ["courses", tables.races ?? []],
    ["engagements", tables.race_entries ?? []],
    ["resultats", tables.race_results ?? []],
  ];
}

/** Tables de l'ancienne base volontairement non reprises (voir docs/MODELE-DONNEES.md). */
export const NON_REPRISES = ["tournaments", "tournament_participants", "tournament_results", "leaderboard", "sessions", "users"];
