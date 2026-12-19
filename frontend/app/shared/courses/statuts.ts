/** Filtres de statut de la liste des courses, partagés entre serveur et page. */
export const STATUTS = {
  "a-venir": { api: "scheduled", libelle: "À venir" },
  terminees: { api: "completed", libelle: "Terminées" },
  annulees: { api: "cancelled", libelle: "Annulées" },
} as const;

export type FiltreStatut = keyof typeof STATUTS;

/** Une course telle que l'affichent la liste et l'accueil. */
export interface LigneCourse {
  id: string;
  nom: string;
  numero: number | null;
  /** ISO 8601, ou null si la base n'a pas de date exploitable. */
  depart: string | null;
  statut: string;
  distanceMetres: number | null;
  hippodrome: string | null;
  partants: number;
  gagnant: string | null;
}
