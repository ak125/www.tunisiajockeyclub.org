/**
 * Fiches publiques (cheval, jockey, entraîneur), lues dans Convex (étape M3)
 * avec la politique commune des pages publiques : trois issues pour la page
 * (ok, introuvable, indisponible), jamais de fiche de secours.
 */
import { api } from "@fafa/convex/convex/_generated/api";
import { type FunctionReturnType } from "convex/server";
import { Effect } from "effect";
import { type ErreurLecture, issuePourPage, type IssueLecture, REF_VALIDE, SaisieInvalide } from "~/server/lecture/lecture-api.server";
import {
  dependancesConvexParDefaut,
  type DependancesConvex,
  lireConvex,
} from "~/server/lecture/lecture-convex.server";

export type FicheCheval = NonNullable<FunctionReturnType<typeof api.publiques.cheval>>;
export type FicheLicencie = NonNullable<FunctionReturnType<typeof api.publiques.licencie>>;
export type Participation = FicheCheval["courses"][number];

export type TypeProfil = "chevaux" | "jockeys" | "entraineurs";
interface FichesParType {
  chevaux: FicheCheval;
  jockeys: FicheLicencie;
  entraineurs: FicheLicencie;
}

export function lireProfil<T extends TypeProfil>(
  type: T,
  id: string,
  d: DependancesConvex,
): Effect.Effect<FichesParType[T], ErreurLecture> {
  if (!REF_VALIDE.test(id)) return Effect.fail(new SaisieInvalide({ ref: id }));
  const lecture =
    type === "chevaux"
      ? lireConvex(api.publiques.cheval, { ref: id }, id, d)
      : lireConvex(api.publiques.licencie, { ref: id, role: type === "jockeys" ? "jockey" : "entraineur" }, id, d);
  return lecture as Effect.Effect<FichesParType[T], ErreurLecture>;
}

export function lireProfilPourPage<T extends TypeProfil>(
  type: T,
  id: string | undefined,
  d: DependancesConvex = dependancesConvexParDefaut(),
  signal?: AbortSignal,
): Promise<IssueLecture<FichesParType[T]>> {
  return issuePourPage(lireProfil(type, id ?? "", d), `Fiche ${type} ${id ?? ""}`, signal);
}
