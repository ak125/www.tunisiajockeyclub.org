/** Saisie des courses : types renvoyés par l'API et libellés, partagés entre serveur et pages. */

export interface Referentiels {
  hippodromes: { id: string; nom: string }[];
  chevaux: { id: string; nom: string; immatriculation: string }[];
  jockeys: { id: string; nom: string; licence: string }[];
}

export interface LigneListe {
  id: string;
  nom: string;
  numero: number;
  date: string;
  heure: string;
  hippodrome: string;
  statut: string;
  partants: number;
  arriveeSaisie: boolean;
}

export interface Partant {
  chevalId: string;
  cheval?: string;
  jockeyId: string | null;
  numero: number | null;
  corde: number | null;
  poidsKg: number | null;
  nonPartant: boolean;
  motifNonPartant: string | null;
}

export interface LigneArrivee {
  chevalId: string;
  place: number;
  disqualifie: boolean;
  motifDisqualification: string | null;
  tempsSecondes: number | null;
  longueurs: number | null;
}

export interface CourseDetail {
  id: string;
  nom: string;
  numero: number;
  date: string;
  heure: string;
  hippodromeId: string;
  hippodrome: string;
  distanceMetres: number;
  type: string | null;
  categorie: string | null;
  conditions: string | null;
  terrain: string | null;
  allocationDinars: number | null;
  partantsMax: number | null;
  statut: string;
  depart: string;
  partants: Partant[];
  arrivee: LigneArrivee[];
  historique: { date: string; auteur: string; motif: string | null; correction: boolean }[];
}

export const LIBELLES_STATUT: Record<string, string> = {
  scheduled: "Programmée",
  confirmed: "Programmée",
  completed: "Arrivée saisie",
  finished: "Arrivée saisie",
  cancelled: "Annulée",
};
