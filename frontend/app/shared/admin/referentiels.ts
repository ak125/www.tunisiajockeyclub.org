/**
 * Référentiels saisis par les opérateurs : description des formulaires,
 * partagée entre serveur (lecture du formulaire) et pages (affichage). Les
 * règles sont vérifiées par l'API (/api/admin/referentiels).
 */

export const TYPES = ["chevaux", "jockeys", "entraineurs", "proprietaires", "hippodromes"] as const;
export type TypeReferentiel = (typeof TYPES)[number];

export const estType = (v: string | undefined): v is TypeReferentiel =>
  (TYPES as readonly string[]).includes(v ?? "");

export const LIBELLES: Record<TypeReferentiel, { pluriel: string; singulier: string; nouveau: string }> = {
  chevaux: { pluriel: "Chevaux", singulier: "Cheval", nouveau: "Nouveau cheval" },
  jockeys: { pluriel: "Jockeys", singulier: "Jockey", nouveau: "Nouveau jockey" },
  entraineurs: { pluriel: "Entraîneurs", singulier: "Entraîneur", nouveau: "Nouvel entraîneur" },
  proprietaires: { pluriel: "Propriétaires", singulier: "Propriétaire", nouveau: "Nouveau propriétaire" },
  hippodromes: { pluriel: "Hippodromes", singulier: "Hippodrome", nouveau: "Nouvel hippodrome" },
};

export type Champ =
  | { nom: string; libelle: string; type: "texte"; requis?: boolean; max: number; aide?: string }
  | { nom: string; libelle: string; type: "nombre"; requis?: boolean; min: number; max: number; pas?: number }
  | { nom: string; libelle: string; type: "date"; requis?: boolean }
  | { nom: string; libelle: string; type: "choix"; requis?: boolean; options: { valeur: string; libelle: string }[] }
  | { nom: string; libelle: string; type: "reference"; reference: "proprietaires" | "entraineurs" }
  | { nom: string; libelle: string; type: "case" };

const actif: Champ = { nom: "actif", libelle: "Actif (peut être engagé dans une course)", type: "case" };
const personne: Champ[] = [
  { nom: "prenom", libelle: "Prénom", type: "texte", max: 60 },
  { nom: "nom", libelle: "Nom", type: "texte", requis: true, max: 60 },
];
const licence: Champ = { nom: "licence", libelle: "Numéro de licence", type: "texte", requis: true, max: 40 };

export const CHAMPS: Record<TypeReferentiel, Champ[]> = {
  chevaux: [
    { nom: "nom", libelle: "Nom", type: "texte", requis: true, max: 80 },
    { nom: "immatriculation", libelle: "Immatriculation", type: "texte", requis: true, max: 40 },
    { nom: "dateNaissance", libelle: "Date de naissance", type: "date", requis: true },
    {
      nom: "sexe",
      libelle: "Sexe",
      type: "choix",
      options: [
        { valeur: "M", libelle: "Mâle" },
        { valeur: "F", libelle: "Femelle" },
        { valeur: "H", libelle: "Hongre" },
      ],
    },
    { nom: "robe", libelle: "Robe", type: "texte", max: 40 },
    { nom: "race", libelle: "Race", type: "texte", max: 60 },
    { nom: "pere", libelle: "Père", type: "texte", max: 80 },
    { nom: "mere", libelle: "Mère", type: "texte", max: 80 },
    { nom: "proprietaireId", libelle: "Propriétaire", type: "reference", reference: "proprietaires" },
    { nom: "entraineurId", libelle: "Entraîneur", type: "reference", reference: "entraineurs" },
    actif,
  ],
  jockeys: [
    ...personne,
    licence,
    { nom: "poidsKg", libelle: "Poids (kg)", type: "nombre", min: 30, max: 90, pas: 0.5 },
    { nom: "tailleCm", libelle: "Taille (cm)", type: "nombre", min: 120, max: 210 },
    actif,
  ],
  entraineurs: [
    ...personne,
    licence,
    { nom: "lieuEcurie", libelle: "Lieu de l’écurie", type: "texte", max: 100 },
    { nom: "specialite", libelle: "Spécialité", type: "texte", max: 60 },
    { nom: "anneesExperience", libelle: "Années d’expérience", type: "nombre", min: 0, max: 80 },
    actif,
  ],
  proprietaires: [
    { nom: "ecurie", libelle: "Écurie", type: "texte", max: 100, aide: "Un nom ou une écurie au moins." },
    { nom: "prenom", libelle: "Prénom", type: "texte", max: 60 },
    { nom: "nom", libelle: "Nom", type: "texte", max: 60 },
    { nom: "couleurs", libelle: "Couleurs", type: "texte", max: 200 },
    { nom: "numeroEnregistrement", libelle: "Numéro d’enregistrement", type: "texte", max: 40 },
    actif,
  ],
  hippodromes: [
    { nom: "nom", libelle: "Nom", type: "texte", requis: true, max: 100 },
    { nom: "code", libelle: "Code", type: "texte", requis: true, max: 20, aide: "Majuscules, chiffres et tirets (ex. : KSR)." },
    { nom: "ville", libelle: "Ville", type: "texte", max: 100 },
    { nom: "typePiste", libelle: "Type de piste", type: "texte", max: 40 },
    { nom: "capacite", libelle: "Capacité (places)", type: "nombre", min: 0, max: 200000 },
  ],
};

export interface LigneReferentiel {
  id: string;
  libelle: string;
  detail: string | null;
  actif: boolean | null;
}

export type Fiche = Record<string, string | number | boolean | null>;
