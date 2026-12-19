/** Comptes de connexion (administrateurs) : types et libellés partagés. */

export type RoleCompte = "member" | "operator" | "admin";

export const LIBELLES_ROLE: Record<RoleCompte, string> = {
  member: "Membre",
  operator: "Opérateur",
  admin: "Administrateur",
};

export const ROLES_COMPTE = Object.keys(LIBELLES_ROLE) as RoleCompte[];

export const DESCRIPTIONS_ROLE: Record<RoleCompte, string> = {
  member: "Consulte Mon espace.",
  operator: "Saisit les courses, les arrivées et les fiches.",
  admin: "Tout, y compris les comptes et la supervision.",
};

export interface LigneCompte {
  id: string;
  email: string;
  prenom: string | null;
  nom: string | null;
  role: RoleCompte;
  actif: boolean;
  motDePasseProvisoire: boolean;
  creeLe: string;
}

export interface FicheCompte extends LigneCompte {
  historique: { action: string; details: unknown; le: string; par: string | null }[];
}

export const LIBELLES_ACTION: Record<string, string> = {
  creation: "Compte créé",
  role: "Rôle modifié",
  activation: "Compte réactivé",
  desactivation: "Compte désactivé",
  identite: "Nom modifié",
  reinitialisation: "Mot de passe réinitialisé",
  mot_de_passe_change: "Mot de passe changé par la personne",
};

export const nomCompte = (c: Pick<LigneCompte, "prenom" | "nom" | "email">) =>
  [c.prenom, c.nom].filter(Boolean).join(" ") || c.email;
