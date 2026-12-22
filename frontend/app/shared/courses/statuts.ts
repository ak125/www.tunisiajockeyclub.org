/** Filtres de statut de la liste des courses, partagés entre serveur et page. */
export const STATUTS = {
  "a-venir": { libelle: "À venir" },
  terminees: { libelle: "Terminées" },
  annulees: { libelle: "Annulées" },
} as const;

export type FiltreStatut = keyof typeof STATUTS;

/** Statuts d'une course dans Convex, tels que le public les lit. */
export const LIBELLES_STATUT: Record<string, string> = {
  programmee: "À venir",
  declaree: "Arrivée en attente d'officialisation",
  officielle: "Résultat officiel",
  annulee: "Annulée",
};

/** Une course telle que l'affichent la liste et l'accueil. */
export interface LigneCourse {
  id: string;
  nom: string;
  numero: number | null;
  /** ISO 8601 (heure de Tunis), ou null si la date n'est pas connue. */
  depart: string | null;
  /** Vrai si seule la date est connue (pas l'heure). */
  sansHeure: boolean;
  statut: string;
  distanceMetres: number | null;
  hippodrome: string | null;
  partants: number;
  gagnant: string | null;
}

/** Date et heure locales de Tunis (UTC+1 toute l'année) → ISO 8601. */
export function departIso(date: string | null, heure: string | null): string | null {
  if (!date) return null;
  return `${date}T${heure ?? "12:00"}:00+01:00`;
}
