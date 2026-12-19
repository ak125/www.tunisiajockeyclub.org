/** Champs du nom d'une personne licenciée (jockey, entraîneur, propriétaire). */
export const NOM_PERSONNE = { firstName: true, lastName: true } as const;

/** « Prénom Nom », ou null si aucun des deux n'est connu. */
export function nomPersonne(
  p: { firstName: string | null; lastName: string | null } | null | undefined,
): string | null {
  return `${p?.firstName ?? ''} ${p?.lastName ?? ''}`.trim() || null;
}
