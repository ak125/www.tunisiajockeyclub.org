/** Client Convex factice pour les tests des lectures publiques (aucun réseau). */
import { type FunctionReference, getFunctionName } from "convex/server";
import { ConvexError } from "convex/values";
import { type DependancesConvex } from "./lecture-convex.server";

type Reponse = unknown | ((args: Record<string, unknown>) => unknown);

export function convexFactice(reponses: Record<string, Reponse>, autres: Partial<DependancesConvex> = {}) {
  const appels: { fonction: string; args: Record<string, unknown> }[] = [];
  const d: DependancesConvex = {
    client: {
      query: (async (fonction: FunctionReference<"query">, args: Record<string, unknown>) => {
        const nom = getFunctionName(fonction);
        appels.push({ fonction: nom, args });
        if (!(nom in reponses)) throw new Error(`Requête inattendue : ${nom}`);
        const r = reponses[nom];
        return typeof r === "function" ? (r as (a: Record<string, unknown>) => unknown)(args) : r;
      }) as DependancesConvex["client"]["query"],
    },
    delaiMs: 50,
    reprises: 2,
    premiereAttenteMs: 1,
    ...autres,
  };
  return { d, appels };
}

export const panne = () => {
  throw new TypeError("fetch failed");
};

export const erreurMetier = (code: string) => () => {
  throw new ConvexError({ code });
};
