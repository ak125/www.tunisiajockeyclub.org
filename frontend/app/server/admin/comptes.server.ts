/**
 * Comptes (administrateurs) : lecture des formulaires. Les règles
 * (identifiant, rôle, garde-fous) sont vérifiées par Convex.
 */
import { estRoleCompte, type RoleCompte } from "~/shared/admin/comptes";

const texte = (f: FormData, cle: string): string => {
  const v = f.get(cle);
  return typeof v === "string" ? v.trim() : "";
};

const roleLu = (f: FormData): RoleCompte | null => {
  const r = texte(f, "role");
  return estRoleCompte(r) ? r : null;
};

export function lireFormulaireCreation(f: FormData) {
  return { identifiant: texte(f, "identifiant").toLowerCase(), nomAffiche: texte(f, "nomAffiche"), role: roleLu(f) };
}

/**
 * Fiche d'un compte. Rôle et case « actif » ne sont pas affichés sur son
 * propre compte : absents du formulaire, ils ne sont pas envoyés.
 */
export function lireFormulaireModification(f: FormData) {
  const role = roleLu(f);
  return {
    nomAffiche: texte(f, "nomAffiche"),
    ...(f.has("role") && role !== null && { role }),
    ...(f.has("actifAffiche") && { actif: f.get("actif") === "on" }),
  };
}
