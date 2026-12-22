/**
 * Fiches (chevaux, licenciés, hippodromes) : passage formulaire ↔ Convex.
 * Les règles (unicité, licences, formats) sont vérifiées par Convex ; ici,
 * on ne fait que convertir les champs décrits dans ~/shared/admin/referentiels.
 */
import { api } from "@fafa/convex/convex/_generated/api";
import  { type Id } from "@fafa/convex/convex/_generated/dataModel";
import  { type ConvexHttpClient } from "convex/browser";
import {
  CHAMPS,
  estLicencie,
  type Fiche,
  type LigneReferentiel,
  TYPE_LICENCE,
  type TypeReferentiel,
} from "~/shared/admin/referentiels";

type Lecture<T> = { ok: true; valeurs: T } | { ok: false; erreurs: string[] };

const texte = (f: FormData, cle: string): string => {
  const v = f.get(cle);
  return typeof v === "string" ? v.trim() : "";
};
const facultatif = (f: FormData, cle: string) => texte(f, cle) || undefined;
const coche = (f: FormData, cle: string) => f.get(cle) === "on";

function entier(f: FormData, cle: string, erreurs: string[]): number | undefined {
  const brut = texte(f, cle);
  if (brut === "") return undefined;
  if (!/^\d{1,9}$/.test(brut)) {
    const c = Object.values(CHAMPS).flat().find((x) => x.nom === cle);
    erreurs.push(`${c?.libelle ?? cle} : nombre entier attendu.`);
    return undefined;
  }
  return Number(brut);
}

function un<T extends string>(valeur: string, permises: readonly T[]): T | undefined {
  return (permises as readonly string[]).includes(valeur) ? (valeur as T) : undefined;
}

// ---------------------------------------------------------------- lectures Convex

/** Liste d'un type de fiche. */
export async function listeFiches(c: ConvexHttpClient, type: TypeReferentiel): Promise<LigneReferentiel[]> {
  const lignes = estLicencie(type)
    ? await c.query(api.referentiels.liste, { type: "licencies", typeLicence: TYPE_LICENCE[type] })
    : await c.query(api.referentiels.liste, { type });
  return lignes.map((l) => ({ id: l.id, libelle: l.libelle, detail: l.detail, actif: l.actif }));
}

/** Choix « propriétaire » et « entraîneur » d'un cheval : la valeur est la personne, pas la licence. */
export async function personnesLicenciees(c: ConvexHttpClient, type: "proprietaires" | "entraineurs") {
  const lignes = await c.query(api.referentiels.liste, { type: "licencies", typeLicence: TYPE_LICENCE[type] });
  return lignes.map((l) => ({
    id: ("personneId" in l ? l.personneId : l.id) as string,
    libelle: l.libelle,
    detail: l.detail,
    actif: l.actif,
  }));
}

/** Une fiche, à plat pour le formulaire ; null si inconnue ou d'un autre type. */
export async function lireFiche(c: ConvexHttpClient, type: TypeReferentiel, id: string): Promise<Fiche | null> {
  if (type === "chevaux") {
    const ch = await c.query(api.referentiels.cheval, { id });
    if (ch === null) return null;
    return {
      id: ch._id,
      titre: ch.nom,
      nom: ch.nom,
      immatriculation: ch.immatriculation,
      dateNaissance: ch.dateNaissance ?? null,
      sexe: ch.sexe ?? null,
      robe: ch.robe ?? null,
      race: ch.race ?? null,
      paysNaissance: ch.paysNaissance ?? null,
      pere: ch.pere ?? null,
      mere: ch.mere ?? null,
      proprietaireId: ch.proprietaireId ?? null,
      entraineurId: ch.entraineurId ?? null,
      actif: ch.statut === "actif",
    };
  }
  if (type === "hippodromes") {
    const h = await c.query(api.referentiels.hippodrome, { id });
    if (h === null) return null;
    return {
      id: h._id,
      titre: h.nom,
      nom: h.nom,
      code: h.code,
      ville: h.ville ?? null,
      pistePlat: h.pistes.includes("plat"),
      pisteObstacle: h.pistes.includes("obstacle"),
    };
  }
  const r = await c.query(api.referentiels.licencie, { id });
  if (r === null || r.personne === null || r.licence.type !== TYPE_LICENCE[type]) return null;
  const { licence: l, personne: p } = r;
  return {
    id: l._id,
    titre: p.nomAffiche,
    personneId: p._id,
    typePersonne: p.type,
    prenom: p.prenom ?? null,
    nom: p.nom,
    nationalite: p.nationalite ?? null,
    numero: l.numero,
    statut: l.statut,
    saison: l.saison ?? null,
    debut: l.debut ?? null,
    fin: l.fin ?? null,
    couleurs: l.couleurs ?? null,
    autresLicences: r.autresLicences.map((a) => `${a.type} ${a.numero}`).join(", ") || null,
  };
}

// ---------------------------------------------------------------- écriture

/**
 * Enregistre une fiche (création sans `id`) et renvoie son identifiant.
 * Une saisie illisible est refusée ici, avant tout appel.
 */
export async function enregistrerFiche(
  c: ConvexHttpClient,
  type: TypeReferentiel,
  id: string | null,
  f: FormData,
): Promise<Lecture<() => Promise<string>>> {
  const erreurs: string[] = [];
  let appel: () => Promise<string>;
  if (type === "chevaux") {
    const args = {
      ...(id ? { id: id as Id<"chevaux"> } : {}),
      nom: texte(f, "nom"),
      immatriculation: texte(f, "immatriculation"),
      dateNaissance: facultatif(f, "dateNaissance"),
      sexe: un(texte(f, "sexe"), ["male", "femelle", "hongre"] as const),
      robe: facultatif(f, "robe"),
      race: facultatif(f, "race"),
      paysNaissance: facultatif(f, "paysNaissance"),
      pere: facultatif(f, "pere"),
      mere: facultatif(f, "mere"),
      proprietaireId: facultatif(f, "proprietaireId") as Id<"personnes"> | undefined,
      entraineurId: facultatif(f, "entraineurId") as Id<"personnes"> | undefined,
      actif: coche(f, "actif"),
    };
    appel = () => c.mutation(api.referentiels.enregistrerCheval, args);
  } else if (type === "hippodromes") {
    const args = {
      ...(id ? { id: id as Id<"hippodromes"> } : {}),
      nom: texte(f, "nom"),
      code: texte(f, "code"),
      ville: facultatif(f, "ville"),
      pistes: [...(coche(f, "pistePlat") ? (["plat"] as const) : []), ...(coche(f, "pisteObstacle") ? (["obstacle"] as const) : [])],
    };
    appel = () => c.mutation(api.referentiels.enregistrerHippodrome, args);
  } else {
    const statut = un(texte(f, "statut"), ["active", "suspendue", "expiree"] as const);
    if (statut === undefined) erreurs.push("Licence : choisissez un statut.");
    const args = {
      ...(id ? { id: id as Id<"licences"> } : {}),
      personne: {
        type: type === "proprietaires" ? (un(texte(f, "typePersonne"), ["personne", "ecurie"] as const) ?? "personne") : ("personne" as const),
        prenom: facultatif(f, "prenom"),
        nom: texte(f, "nom"),
        nationalite: facultatif(f, "nationalite"),
      },
      licence: {
        type: TYPE_LICENCE[type],
        numero: texte(f, "numero"),
        statut: statut ?? ("active" as const),
        saison: entier(f, "saison", erreurs),
        debut: facultatif(f, "debut"),
        fin: facultatif(f, "fin"),
        couleurs: type === "proprietaires" ? facultatif(f, "couleurs") : undefined,
      },
    };
    appel = () => c.mutation(api.referentiels.enregistrerLicencie, args);
  }
  return erreurs.length ? { ok: false, erreurs } : { ok: true, valeurs: appel };
}
