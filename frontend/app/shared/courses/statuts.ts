/** Filtres de statut de la liste des courses, partagés entre serveur et page. */
export const STATUTS = {
  "a-venir": { api: "scheduled", libelle: "À venir" },
  terminees: { api: "completed", libelle: "Terminées" },
  annulees: { api: "cancelled", libelle: "Annulées" },
} as const;

export type FiltreStatut = keyof typeof STATUTS;
