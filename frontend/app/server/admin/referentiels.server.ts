/**
 * Référentiels (chevaux, jockeys, entraîneurs, propriétaires, hippodromes) :
 * lecture des formulaires d'après leur description partagée
 * (~/shared/admin/referentiels). Les règles sont vérifiées par l'API.
 */
import { CHAMPS, type TypeReferentiel } from "~/shared/admin/referentiels";

type Valeur = string | number | boolean | null;

const texte = (f: FormData, cle: string): string => {
  const v = f.get(cle);
  return typeof v === "string" ? v.trim() : "";
};

/**
 * Corps envoyé à l'API. Choix ou référence vides → null ; nombre vide → null,
 * virgule acceptée, saisie illisible transmise telle quelle pour que l'API la
 * refuse avec un message. Une case non cochée est absente du formulaire :
 * elle vaut false.
 */
export function lireFormulaireReferentiel(type: TypeReferentiel, f: FormData): Record<string, Valeur> {
  const corps: Record<string, Valeur> = {};
  for (const c of CHAMPS[type]) {
    const brut = texte(f, c.nom);
    switch (c.type) {
      case "case":
        corps[c.nom] = f.get(c.nom) === "on";
        break;
      case "nombre": {
        const v = brut.replace(",", ".");
        corps[c.nom] = v === "" ? null : Number.isFinite(Number(v)) ? Number(v) : brut;
        break;
      }
      case "choix":
      case "reference":
        corps[c.nom] = brut === "" ? null : brut;
        break;
      default:
        corps[c.nom] = brut;
    }
  }
  return corps;
}
