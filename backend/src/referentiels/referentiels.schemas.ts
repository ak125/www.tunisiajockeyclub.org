import { z } from 'zod';

/**
 * Fiches des référentiels saisies par les opérateurs : hippodromes,
 * chevaux, jockeys, entraîneurs et propriétaires. Messages en français,
 * qui nomment le champ.
 */

const texte = (libelle: string, min: number, max: number) =>
  z
    .string({ error: `${libelle} : obligatoire.` })
    .trim()
    .min(min, `${libelle} : ${min} caractère(s) au moins.`)
    .max(max, `${libelle} : ${max} caractères au plus.`);

/** Texte facultatif : vide → null. */
const texteOptionnel = (libelle: string, max: number) =>
  z
    .string()
    .trim()
    .max(max, `${libelle} : ${max} caractères au plus.`)
    .transform((v) => (v === '' ? null : v))
    .nullable()
    .optional();

const nombre = (libelle: string, min: number, max: number, entier = false) => {
  const n = z
    .number({ error: `${libelle} : nombre attendu.` })
    .min(min, `${libelle} : ${min} au minimum.`)
    .max(max, `${libelle} : ${max} au maximum.`);
  return (entier ? n.int(`${libelle} : nombre entier attendu.`) : n)
    .nullable()
    .optional();
};

const reference = texteOptionnel('Référence', 64);
const actif = z.boolean().optional();

/** Licence ou immatriculation : lettres, chiffres, tirets, points, barres. */
const identifiant = (libelle: string) =>
  texte(libelle, 2, 40).regex(
    /^[\p{L}\d][\p{L}\d ./-]*$/u,
    `${libelle} : lettres, chiffres, espaces, points, tirets ou barres.`,
  );

export const HippodromeSchema = z.object({
  nom: texte('Nom', 2, 100),
  code: texte('Code', 2, 20).regex(
    /^[A-Z0-9-]+$/,
    'Code : majuscules, chiffres et tirets.',
  ),
  ville: texteOptionnel('Ville', 100),
  typePiste: texteOptionnel('Type de piste', 40),
  capacite: nombre('Capacité', 0, 200_000, true),
});

export const SEXES = ['M', 'F', 'H'] as const;

export const ChevalSchema = z.object({
  nom: texte('Nom', 2, 80),
  immatriculation: identifiant('Immatriculation'),
  dateNaissance: z
    .string({ error: 'Date de naissance : obligatoire.' })
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Date de naissance : format AAAA-MM-JJ.')
    .refine(
      (j) => !Number.isNaN(Date.parse(`${j}T00:00:00Z`)),
      'Date de naissance invalide.',
    ),
  sexe: z
    .enum(SEXES, { error: 'Sexe : M (mâle), F (femelle) ou H (hongre).' })
    .nullable()
    .optional(),
  robe: texteOptionnel('Robe', 40),
  race: texteOptionnel('Race', 60),
  pere: texteOptionnel('Père', 80),
  mere: texteOptionnel('Mère', 80),
  proprietaireId: reference,
  entraineurId: reference,
  actif,
});

const personne = {
  prenom: texteOptionnel('Prénom', 60),
  nom: texte('Nom', 1, 60),
};

export const JockeySchema = z.object({
  ...personne,
  licence: identifiant('Licence'),
  poidsKg: nombre('Poids (kg)', 30, 90),
  tailleCm: nombre('Taille (cm)', 120, 210, true),
  actif,
});

export const EntraineurSchema = z.object({
  ...personne,
  licence: identifiant('Licence'),
  lieuEcurie: texteOptionnel('Lieu de l’écurie', 100),
  specialite: texteOptionnel('Spécialité', 60),
  anneesExperience: nombre('Années d’expérience', 0, 80, true),
  actif,
});

export const ProprietaireSchema = z.object({
  prenom: texteOptionnel('Prénom', 60),
  nom: texteOptionnel('Nom', 60),
  ecurie: texteOptionnel('Écurie', 100),
  couleurs: texteOptionnel('Couleurs', 200),
  numeroEnregistrement: texteOptionnel('Numéro d’enregistrement', 40),
  actif,
});

export const TYPES = [
  'hippodromes',
  'chevaux',
  'jockeys',
  'entraineurs',
  'proprietaires',
] as const;
export type TypeReferentiel = (typeof TYPES)[number];

export const SCHEMAS = {
  hippodromes: HippodromeSchema,
  chevaux: ChevalSchema,
  jockeys: JockeySchema,
  entraineurs: EntraineurSchema,
  proprietaires: ProprietaireSchema,
} as const;
