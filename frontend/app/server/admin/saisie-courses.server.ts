/**
 * Saisie des courses (opérateurs et administrateurs) : lecture des
 * formulaires en arguments Convex. Les règles métier sont vérifiées par
 * Convex ; ici, on ne fait que convertir les champs : nombres décimaux en
 * entiers (millimes, grammes, millisecondes), sans arrondi silencieux.
 */
import  { type Id } from "@fafa/convex/convex/_generated/dataModel";
import { ISSUES_ARRIVEE, type Partant } from "~/shared/admin/saisie-courses";

const texte = (f: FormData, cle: string): string => {
  const v = f.get(cle);
  return typeof v === "string" ? v.trim() : "";
};
const facultatif = (f: FormData, cle: string) => texte(f, cle) || undefined;

type Lecture<T> = { ok: true; valeurs: T } | { ok: false; erreurs: string[] };

/** Accumule les erreurs de lecture d'un formulaire, avec le libellé du champ. */
class Lecteur {
  readonly erreurs: string[] = [];
  private readonly f: FormData;
  constructor(f: FormData) {
    this.f = f;
  }

  entier(cle: string, libelle: string, requis = false): number | undefined {
    const brut = texte(this.f, cle);
    if (brut === "") {
      if (requis) this.erreurs.push(`${libelle} : obligatoire.`);
      return undefined;
    }
    if (!/^\d{1,9}$/.test(brut)) {
      this.erreurs.push(`${libelle} : nombre entier attendu.`);
      return undefined;
    }
    return Number(brut);
  }

  /** « 52,5 » → 52 500 : trois décimales au plus, jamais d'arrondi. */
  milliemes(cle: string, libelle: string): number | undefined {
    const brut = texte(this.f, cle).replace(/\s/g, "");
    if (brut === "") return undefined;
    const m = /^(\d{1,9})(?:[.,](\d{1,3}))?$/.exec(brut);
    if (!m) {
      this.erreurs.push(`${libelle} : nombre attendu (trois décimales au plus).`);
      return undefined;
    }
    return Number(m[1]) * 1000 + Number((m[2] ?? "").padEnd(3, "0"));
  }

  fin<T>(valeurs: T): Lecture<T> {
    return this.erreurs.length ? { ok: false, erreurs: this.erreurs } : { ok: true, valeurs };
  }
}

/** Fiche course (création ou modification) : arguments de saisie.creerCourse / modifierCourse. */
export function lireFormulaireCourse(f: FormData) {
  const l = new Lecteur(f);
  const piste = texte(f, "piste");
  const valeurs = {
    hippodromeId: texte(f, "hippodromeId") as Id<"hippodromes">,
    date: texte(f, "date"),
    numero: l.entier("numero", "Numéro", true) ?? 0,
    nom: texte(f, "nom"),
    heureDepart: facultatif(f, "heureDepart"),
    distanceM: l.entier("distanceM", "Distance", true) ?? 0,
    piste: piste === "plat" || piste === "obstacle" ? piste : undefined,
    type: facultatif(f, "type"),
    categorie: facultatif(f, "categorie"),
    conditions: facultatif(f, "conditions"),
    allocationMillimes: l.milliemes("allocation", "Allocation"),
    partantsMax: l.entier("partantsMax", "Partants maximum"),
  } as const;
  if (valeurs.hippodromeId === "") l.erreurs.push("Hippodrome : obligatoire.");
  if (valeurs.date === "") l.erreurs.push("Date : obligatoire.");
  return l.fin(valeurs);
}

/** Lignes `partants.<i>.<champ>` ; une ligne sans cheval est ignorée (ligne vide du formulaire). */
export function lireFormulairePartants(f: FormData) {
  const l = new Lecteur(f);
  const indices = new Set<string>();
  for (const cle of f.keys()) {
    const m = /^partants\.(\d+)\./.exec(cle);
    if (m?.[1]) indices.add(m[1]);
  }
  const partants = [...indices]
    .sort((a, b) => Number(a) - Number(b))
    .map((i) => `partants.${i}.`)
    .filter((p) => texte(f, `${p}chevalId`) !== "")
    .map((p, rang) => ({
      chevalId: texte(f, `${p}chevalId`) as Id<"chevaux">,
      jockeyId: (facultatif(f, `${p}jockeyId`) as Id<"personnes"> | undefined),
      dossard: l.entier(`${p}dossard`, `Ligne ${rang + 1}, dossard`),
      corde: l.entier(`${p}corde`, `Ligne ${rang + 1}, corde`),
      poidsG: l.milliemes(`${p}poids`, `Ligne ${rang + 1}, poids`),
      nonPartant: f.get(`${p}nonPartant`) === "on",
      motif: facultatif(f, `${p}motif`),
    }));
  return l.fin({ partants });
}

const estIssue = (v: string): v is keyof typeof ISSUES_ARRIVEE => v in ISSUES_ARRIVEE;

/**
 * Arrivée : une ligne par partant. Les non-partants sont repris tels quels
 * (Convex attend chaque partant). Arguments de courses.enregistrerArrivee
 * et courses.corrigerResultat.
 */
export function lireFormulaireArrivee(f: FormData, partants: Partant[]) {
  const l = new Lecteur(f);
  const lignes = partants.map((p) => {
    if (p.statut === "non_partant") return { partantId: p.partantId, statut: "non_partant" as const, motif: p.motif ?? undefined };
    const n = `arrivee.${p.partantId}.`;
    const nom = `N° ${p.dossard ?? "?"} ${p.cheval ?? ""}`.trim();
    const issue = texte(f, `${n}issue`);
    if (!estIssue(issue)) l.erreurs.push(`${nom} : choisissez une issue.`);
    return {
      partantId: p.partantId,
      statut: estIssue(issue) ? issue : ("couru" as const),
      placeArrivee: l.entier(`${n}place`, `${nom}, place`),
      tempsMs: l.milliemes(`${n}temps`, `${nom}, temps`),
      ecartTexte: facultatif(f, `${n}ecart`),
      motif: facultatif(f, `${n}motif`),
    };
  });
  return l.fin({ lignes, motif: texte(f, "motif") });
}
