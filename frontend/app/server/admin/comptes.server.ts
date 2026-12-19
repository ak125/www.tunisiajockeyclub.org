/**
 * Comptes (administrateurs) : lecture des formulaires. Les règles (e-mail,
 * rôle, garde-fous) sont vérifiées par l'API.
 */

const texte = (f: FormData, cle: string): string => {
  const v = f.get(cle);
  return typeof v === "string" ? v.trim() : "";
};

export function lireFormulaireCreation(f: FormData) {
  return { email: texte(f, "email"), prenom: texte(f, "prenom"), nom: texte(f, "nom"), role: texte(f, "role") };
}

/**
 * Fiche d'un compte. Rôle et case « actif » ne sont pas affichés sur son
 * propre compte : absents du formulaire, ils ne sont pas envoyés.
 */
export function lireFormulaireModification(f: FormData) {
  return {
    prenom: texte(f, "prenom"),
    nom: texte(f, "nom"),
    ...(f.has("role") && { role: texte(f, "role") }),
    ...(f.has("actifAffiche") && { actif: f.get("actif") === "on" }),
  };
}
