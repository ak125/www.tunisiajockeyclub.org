/**
 * Saisie des courses (opérateurs et administrateurs) : lecture des
 * formulaires. Les règles métier sont vérifiées par l'API ; ici, on ne fait
 * que transformer les champs du formulaire. Types partagés :
 * ~/shared/admin/saisie-courses.
 */

const texte = (f: FormData, cle: string): string => {
  const v = f.get(cle);
  return typeof v === "string" ? v.trim() : "";
};
/**
 * Nombre saisi (virgule acceptée) ; vide → null. Une saisie illisible est
 * transmise telle quelle pour que l'API la refuse avec un message, au lieu
 * de devenir silencieusement « vide ».
 */
const nombre = (f: FormData, cle: string): number | string | null => {
  const brut = texte(f, cle);
  const v = brut.replace(",", ".");
  if (v === "") return null;
  return Number.isFinite(Number(v)) ? Number(v) : brut;
};

const CHAMPS_TEXTE = ["hippodromeId", "date", "heure", "nom", "type", "categorie", "conditions", "terrain"] as const;
const CHAMPS_NOMBRE = ["numero", "distanceMetres", "allocationDinars", "partantsMax"] as const;

/**
 * Champs de la fiche course. Un champ absent du formulaire (désactivé une
 * fois l'arrivée saisie) n'est pas envoyé : l'API le laisse inchangé.
 */
export function lireFormulaireCourse(f: FormData): Record<string, string | number | null> {
  const corps: Record<string, string | number | null> = {};
  for (const cle of CHAMPS_TEXTE) if (f.has(cle)) corps[cle] = texte(f, cle);
  for (const cle of CHAMPS_NOMBRE) if (f.has(cle)) corps[cle] = nombre(f, cle);
  return corps;
}

/** Lignes `partants.<i>.<champ>` ; une ligne sans cheval est ignorée (ligne vide du formulaire). */
export function lireFormulairePartants(f: FormData) {
  const indices = new Set<string>();
  for (const cle of f.keys()) {
    const m = /^partants\.(\d+)\./.exec(cle);
    if (m?.[1]) indices.add(m[1]);
  }
  return {
    partants: [...indices]
      .sort((a, b) => Number(a) - Number(b))
      .map((i) => `partants.${i}.`)
      .filter((p) => texte(f, `${p}chevalId`) !== "")
      .map((p) => ({
        chevalId: texte(f, `${p}chevalId`),
        jockeyId: texte(f, `${p}jockeyId`) || null,
        numero: nombre(f, `${p}numero`),
        corde: nombre(f, `${p}corde`),
        poidsKg: nombre(f, `${p}poidsKg`),
        nonPartant: f.get(`${p}nonPartant`) === "on",
        motifNonPartant: texte(f, `${p}motifNonPartant`),
      })),
  };
}

/**
 * Arrivée : une ligne par partant ; seuls les chevaux avec une place sont
 * enregistrés (les autres partants ne sont pas classés).
 */
export function lireFormulaireArrivee(f: FormData) {
  const chevaux = f.getAll("arrivee.chevalId").filter((v): v is string => typeof v === "string");
  return {
    arrivee: chevaux
      .map((id) => `arrivee.${id}.`)
      .filter((p) => texte(f, `${p}place`) !== "")
      .map((p) => ({
        chevalId: p.slice("arrivee.".length, -1),
        place: nombre(f, `${p}place`),
        disqualifie: f.get(`${p}disqualifie`) === "on",
        motifDisqualification: texte(f, `${p}motifDisqualification`),
        tempsSecondes: nombre(f, `${p}tempsSecondes`),
        longueurs: nombre(f, `${p}longueurs`),
      })),
    motif: texte(f, "motif"),
  };
}
