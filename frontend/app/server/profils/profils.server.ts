/**
 * Lecture des fiches publiques (cheval, jockey, entraîneur) depuis l'API,
 * avec la même politique que la fiche course : délai, reprises sur panne,
 * réponse vérifiée, trois issues pour la page (ok, introuvable,
 * indisponible). Jamais de fiche de secours.
 */
import { Effect } from "effect";
import { type HorseData } from "~/components/profiles/HorseProfile";
import { type JockeyData } from "~/components/profiles/JockeyProfile";
import { type TrainerData } from "~/components/profiles/TrainerProfile";
import {
  dependancesLectureParDefaut,
  type DependancesLecture,
  type ErreurLecture,
  issuePourPage,
  type IssueLecture,
  lireJsonApi,
  REF_VALIDE,
  SaisieInvalide,
} from "~/server/lecture/lecture-api.server";

export type TypeProfil = "chevaux" | "jockeys" | "entraineurs";

interface FichesParType {
  chevaux: HorseData;
  jockeys: JockeyData;
  entraineurs: TrainerData;
}

function estObjet(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}
const texteNonVide = (v: unknown) => typeof v === "string" && v.trim() !== "";
const listeOuAbsente = (v: unknown) => v === undefined || v === null || Array.isArray(v);

/** Champs dont la page a besoin, par type : nom affiché et listes. */
const FORME: { [T in TypeProfil]: { nom: string; listes: string[] } } = {
  chevaux: { nom: "name", listes: ["inscriptions"] },
  jockeys: { nom: "full_name", listes: ["jockey_inscriptions"] },
  entraineurs: { nom: "full_name", listes: ["trained_horses"] },
};

/** Vérifie la forme minimale d'une fiche ; null si elle est inattendue. */
export function depuisApi<T extends TypeProfil>(type: T, json: unknown): FichesParType[T] | null {
  if (!estObjet(json) || !texteNonVide(json.id)) return null;
  const forme = FORME[type];
  if (!texteNonVide(json[forme.nom])) return null;
  if (!forme.listes.every((cle) => listeOuAbsente(json[cle]))) return null;
  return json as unknown as FichesParType[T];
}

export function lireProfil<T extends TypeProfil>(
  type: T,
  id: string,
  d: DependancesLecture,
): Effect.Effect<FichesParType[T], ErreurLecture> {
  if (!REF_VALIDE.test(id)) return Effect.fail(new SaisieInvalide({ ref: id }));
  return lireJsonApi(`/api/profils/${type}/${encodeURIComponent(id)}`, id, (json) => depuisApi(type, json), d);
}

export function lireProfilPourPage<T extends TypeProfil>(
  type: T,
  id: string | undefined,
  d: DependancesLecture = dependancesLectureParDefaut(),
  signal?: AbortSignal,
): Promise<IssueLecture<FichesParType[T]>> {
  return issuePourPage(lireProfil(type, id ?? "", d), `Fiche ${type} ${id ?? ""}`, signal);
}
