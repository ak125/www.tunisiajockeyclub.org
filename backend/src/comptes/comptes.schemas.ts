import { z } from 'zod';
import { ROLES } from '../auth/roles';

/** Comptes de connexion, gérés par les administrateurs. Messages en français. */

const nom = (libelle: string) =>
  z
    .string()
    .trim()
    .max(60, `${libelle} : 60 caractères au plus.`)
    .transform((v) => (v === '' ? null : v))
    .nullable()
    .optional();

const role = z.enum(ROLES, {
  error: 'Rôle : membre, opérateur ou administrateur.',
});

export const CreationCompteSchema = z.object({
  email: z
    .string({ error: 'E-mail : obligatoire.' })
    .trim()
    .toLowerCase()
    .max(254, 'E-mail : 254 caractères au plus.')
    .pipe(z.email('E-mail : adresse invalide.')),
  prenom: nom('Prénom'),
  nom: nom('Nom'),
  role,
});

export const ModificationCompteSchema = z.object({
  prenom: nom('Prénom'),
  nom: nom('Nom'),
  role: role.optional(),
  actif: z.boolean({ error: 'Actif : oui ou non.' }).optional(),
});
