import { z } from 'zod';

/** Statuts qu'un opérateur peut donner à une course. « completed » est posé par la saisie de l'arrivée. */
export const STATUTS_SAISIS = ['scheduled', 'cancelled'] as const;

/** Nombre avec messages en français, nommant le champ. */
function nombre(libelle: string, min: number, max: number, entier = false) {
  const n = z
    .number({ error: `${libelle} : nombre attendu.` })
    .min(min, `${libelle} : ${min} au minimum.`)
    .max(max, `${libelle} : ${max} au maximum.`);
  return entier ? n.int(`${libelle} : nombre entier attendu.`) : n;
}

const jour = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Date obligatoire (AAAA-MM-JJ).')
  .refine((j) => !Number.isNaN(Date.parse(`${j}T00:00:00Z`)), 'Date invalide.');
const heure = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Heure obligatoire (HH:MM).');
const texteOptionnel = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((v) => (v === '' ? null : v))
    .nullable()
    .optional();

export const CourseSaisieSchema = z.object({
  hippodromeId: z.string().min(1, 'Hippodrome obligatoire.'),
  date: jour,
  heure,
  numero: nombre('Numéro de la course', 1, 20, true),
  nom: z
    .string()
    .trim()
    .min(2, 'Nom de la course trop court.')
    .max(120, 'Nom de la course trop long.'),
  distanceMetres: nombre('Distance (m)', 800, 8000, true),
  type: texteOptionnel(40),
  categorie: texteOptionnel(40),
  conditions: texteOptionnel(2000),
  terrain: texteOptionnel(40),
  allocationDinars: nombre('Allocation (DT)', 0, 10_000_000)
    .nullable()
    .optional(),
  partantsMax: nombre('Partants maximum', 2, 30, true).nullable().optional(),
});
export type CourseSaisie = z.infer<typeof CourseSaisieSchema>;

export const CourseModificationSchema = CourseSaisieSchema.partial().extend({
  statut: z.enum(STATUTS_SAISIS).optional(),
});
export type CourseModification = z.infer<typeof CourseModificationSchema>;

export const PartantsSchema = z.object({
  partants: z
    .array(
      z.object({
        chevalId: z.string().min(1, 'Cheval obligatoire.'),
        jockeyId: z.string().min(1).nullable().optional(),
        numero: nombre('Numéro du partant', 1, 30, true),
        corde: nombre('Corde', 1, 30, true).nullable().optional(),
        poidsKg: nombre('Poids (kg)', 40, 80).nullable().optional(),
        nonPartant: z.boolean().default(false),
        motifNonPartant: texteOptionnel(200),
      }),
    )
    .max(30, '30 partants au maximum.'),
});
export type Partants = z.infer<typeof PartantsSchema>;

export const ArriveeSchema = z.object({
  arrivee: z
    .array(
      z.object({
        chevalId: z.string().min(1),
        place: nombre('Place', 1, 30, true),
        disqualifie: z.boolean().default(false),
        motifDisqualification: texteOptionnel(200),
        tempsSecondes: nombre('Temps (s)', 1, 1000).nullable().optional(),
        longueurs: nombre('Écart (longueurs)', 0, 100).nullable().optional(),
      }),
    )
    .min(1, 'Arrivée vide : donnez au moins la place du gagnant.')
    .max(30),
  /** Obligatoire pour corriger une arrivée déjà enregistrée. */
  motif: texteOptionnel(500),
});
export type Arrivee = z.infer<typeof ArriveeSchema>;
