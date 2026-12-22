/**
 * Fiches saisies par les opérateurs : description des formulaires, partagée
 * entre serveur (lecture du formulaire) et pages (affichage). Les règles sont
 * vérifiées par Convex (referentiels.ts).
 *
 * Jockeys, apprentis, entraîneurs et propriétaires sont des licences : une
 * même personne (ou écurie) peut en tenir plusieurs, la fiche est celle de
 * la licence.
 */

export const TYPES = ["chevaux", "jockeys", "apprentis", "entraineurs", "proprietaires", "hippodromes"] as const;
export type TypeReferentiel = (typeof TYPES)[number];
export type TypeLicencie = Exclude<TypeReferentiel, "chevaux" | "hippodromes">;

export const estType = (v: string | undefined): v is TypeReferentiel =>
  (TYPES as readonly string[]).includes(v ?? "");

export const estLicencie = (t: TypeReferentiel): t is TypeLicencie => t !== "chevaux" && t !== "hippodromes";

/** Type de licence Convex de chaque liste de licenciés. */
export const TYPE_LICENCE = {
  jockeys: "jockey",
  apprentis: "apprenti",
  entraineurs: "entraineur",
  proprietaires: "proprietaire",
} as const satisfies Record<TypeLicencie, string>;

export const LIBELLES: Record<TypeReferentiel, { pluriel: string; singulier: string; nouveau: string }> = {
  chevaux: { pluriel: "Chevaux", singulier: "Cheval", nouveau: "Nouveau cheval" },
  jockeys: { pluriel: "Jockeys", singulier: "Jockey", nouveau: "Nouveau jockey" },
  apprentis: { pluriel: "Apprentis", singulier: "Apprenti", nouveau: "Nouvel apprenti" },
  entraineurs: { pluriel: "Entraîneurs", singulier: "Entraîneur", nouveau: "Nouvel entraîneur" },
  proprietaires: { pluriel: "Propriétaires", singulier: "Propriétaire", nouveau: "Nouveau propriétaire" },
  hippodromes: { pluriel: "Hippodromes", singulier: "Hippodrome", nouveau: "Nouvel hippodrome" },
};

export type Champ =
  | { nom: string; libelle: string; type: "texte"; requis?: boolean; max: number; aide?: string }
  | { nom: string; libelle: string; type: "entier"; requis?: boolean; min: number; max: number }
  | { nom: string; libelle: string; type: "date"; requis?: boolean }
  | { nom: string; libelle: string; type: "choix"; requis?: boolean; options: { valeur: string; libelle: string }[] }
  | { nom: string; libelle: string; type: "reference"; reference: "proprietaires" | "entraineurs" }
  | { nom: string; libelle: string; type: "case"; parDefaut?: boolean };

const STATUT_LICENCE: Champ = {
  nom: "statut",
  libelle: "Licence",
  type: "choix",
  requis: true,
  options: [
    { valeur: "active", libelle: "Active" },
    { valeur: "suspendue", libelle: "Suspendue" },
    { valeur: "expiree", libelle: "Expirée" },
  ],
};

const licence = (enPlus: Champ[] = [], ecurie = false): Champ[] => [
  ...(ecurie
    ? [
        {
          nom: "typePersonne",
          libelle: "Titulaire",
          type: "choix",
          requis: true,
          options: [
            { valeur: "personne", libelle: "Une personne" },
            { valeur: "ecurie", libelle: "Une écurie" },
          ],
        } satisfies Champ,
      ]
    : []),
  { nom: "prenom", libelle: ecurie ? "Prénom (personne seulement)" : "Prénom", type: "texte", max: 60 },
  { nom: "nom", libelle: ecurie ? "Nom ou nom de l'écurie" : "Nom", type: "texte", requis: true, max: 100 },
  { nom: "nationalite", libelle: "Nationalité", type: "texte", max: 60 },
  { nom: "numero", libelle: "Numéro de licence", type: "texte", requis: true, max: 40 },
  STATUT_LICENCE,
  { nom: "saison", libelle: "Saison", type: "entier", min: 1900, max: 2200 },
  { nom: "debut", libelle: "Valable du", type: "date" },
  { nom: "fin", libelle: "Valable jusqu'au", type: "date" },
  ...enPlus,
];

export const CHAMPS: Record<TypeReferentiel, Champ[]> = {
  chevaux: [
    { nom: "nom", libelle: "Nom", type: "texte", requis: true, max: 80 },
    { nom: "immatriculation", libelle: "Immatriculation", type: "texte", requis: true, max: 40 },
    { nom: "dateNaissance", libelle: "Date de naissance", type: "date" },
    {
      nom: "sexe",
      libelle: "Sexe",
      type: "choix",
      options: [
        { valeur: "male", libelle: "Mâle" },
        { valeur: "femelle", libelle: "Femelle" },
        { valeur: "hongre", libelle: "Hongre" },
      ],
    },
    { nom: "robe", libelle: "Robe", type: "texte", max: 40 },
    { nom: "race", libelle: "Race", type: "texte", max: 60 },
    { nom: "paysNaissance", libelle: "Pays de naissance", type: "texte", max: 60 },
    { nom: "pere", libelle: "Père", type: "texte", max: 80 },
    { nom: "mere", libelle: "Mère", type: "texte", max: 80 },
    { nom: "proprietaireId", libelle: "Propriétaire", type: "reference", reference: "proprietaires" },
    { nom: "entraineurId", libelle: "Entraîneur", type: "reference", reference: "entraineurs" },
    { nom: "actif", libelle: "En activité (peut être engagé dans une course)", type: "case", parDefaut: true },
  ],
  jockeys: licence(),
  apprentis: licence(),
  entraineurs: licence(),
  proprietaires: licence([{ nom: "couleurs", libelle: "Couleurs", type: "texte", max: 200 }], true),
  hippodromes: [
    { nom: "nom", libelle: "Nom", type: "texte", requis: true, max: 100 },
    { nom: "code", libelle: "Code", type: "texte", requis: true, max: 20, aide: "Majuscules, chiffres et tirets (ex. : KSR)." },
    { nom: "ville", libelle: "Ville", type: "texte", max: 100 },
    { nom: "pistePlat", libelle: "Piste de plat", type: "case", parDefaut: true },
    { nom: "pisteObstacle", libelle: "Piste d'obstacle", type: "case" },
  ],
};

/** Ligne d'une liste ; `id` est celui de la fiche (licence pour un licencié). */
export interface LigneReferentiel {
  id: string;
  libelle: string;
  detail: string | null;
  actif: boolean;
}

export type Fiche = Record<string, string | number | boolean | null>;
