/** Comptes de connexion (administrateurs) : rôles et libellés partagés, tels que stockés dans Convex. */

export type RoleCompte = "membre" | "operateur" | "administrateur";

export const LIBELLES_ROLE: Record<RoleCompte, string> = {
  membre: "Membre",
  operateur: "Opérateur",
  administrateur: "Administrateur",
};

export const ROLES_COMPTE = Object.keys(LIBELLES_ROLE) as RoleCompte[];

export const estRoleCompte = (v: string): v is RoleCompte => (ROLES_COMPTE as string[]).includes(v);

export const DESCRIPTIONS_ROLE: Record<RoleCompte, string> = {
  membre: "Consulte Mon espace.",
  operateur: "Saisit les courses, les arrivées et les fiches.",
  administrateur: "Tout, y compris les comptes et la supervision.",
};

export const LIBELLES_ACTION: Record<string, string> = {
  creation: "Compte créé",
  identite: "Nom modifié",
  role: "Rôle modifié",
  activation: "Compte réactivé",
  desactivation: "Compte désactivé",
  reinitialisation: "Mot de passe réinitialisé",
  changement_mot_de_passe: "Mot de passe changé par la personne",
};

/** Détail du journal « role » : « membre → operateur », en libellés. */
export function detailRole(detail: string | null): string {
  const [avant, apres] = (detail ?? "").split(" → ");
  return avant && apres && estRoleCompte(avant) && estRoleCompte(apres)
    ? ` : ${LIBELLES_ROLE[avant]} → ${LIBELLES_ROLE[apres]}`
    : "";
}
