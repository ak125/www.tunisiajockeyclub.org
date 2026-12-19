import { SetMetadata } from '@nestjs/common';

/** Rôles reconnus, du moins au plus privilégié. */
export const ROLES = ['member', 'operator', 'admin'] as const;
export type Role = (typeof ROLES)[number];

/** Anciennes valeurs encore possibles en base, ramenées aux rôles ci-dessus. */
const ALIAS: Record<string, Role> = {
  member: 'member',
  operator: 'operator',
  operateur: 'operator',
  admin: 'admin',
  super_admin: 'admin',
};

export function normaliserRole(valeur: string | null | undefined): Role {
  return ALIAS[(valeur ?? '').toLowerCase()] ?? 'member';
}

export const ROLES_KEY = 'roles';
/** Réserve une route aux rôles indiqués (vérifié côté serveur à chaque requête). */
export const Roles = (...roles: Role[]) => SetMetadata(ROLES_KEY, roles);

/** Utilisateur exposé dans `request.user` : jamais de mot de passe. */
export interface UtilisateurSession {
  id: string;
  email: string;
  firstName: string | null;
  lastName: string | null;
  role: Role;
  /** Mot de passe provisoire : seules les routes du compte restent ouvertes. */
  doitChangerMotDePasse: boolean;
}
