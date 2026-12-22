import { api } from "@fafa/convex/convex/_generated/api";
import { type LoaderFunctionArgs, Link, type MetaFunction, useLoaderData } from "react-router";
import { lire } from "~/server/convex/appel.server";
import { requireAuth } from "~/utils/auth.server";

export const meta: MetaFunction = () => [{ title: "Administration | Tunisia Jockey Club" }];

/** Jour civil à Tunis (AAAA-MM-JJ). */
const AUJOURDHUI = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Tunis" });

/**
 * Administration : supervision métier, calculée dans Convex (réservée aux
 * administrateurs, vérifié par Convex). Les ratings sont publiés à
 * l'officialisation (docs/RATINGS.md) ; restent comptés ceux non publiés.
 */
export async function loader({ request, context }: LoaderFunctionArgs) {
  await requireAuth({ request, context }, ["admin"]);
  const aujourdhui = AUJOURDHUI.format(new Date());
  return { s: await lire({ request, context }, (c) => c.query(api.supervision.etat, { aujourdhui })) };
}

const STATUT = {
  ok: ["Tout va bien", "bg-green-50 text-green-900 border-green-200"],
  attention: ["Attention", "bg-amber-50 text-amber-900 border-amber-200"],
  critique: ["Critique", "bg-red-50 text-red-900 border-red-200"],
} as const;

// Jour civil AAAA-MM-JJ (sans heure) : formaté en UTC pour ne pas changer de jour.
const FORMAT_JOUR = new Intl.DateTimeFormat("fr-FR", { dateStyle: "long", timeZone: "UTC" });
const jour = (j: string | null, vide: string) => (j ? FORMAT_JOUR.format(new Date(`${j}T00:00:00Z`)) : vide);

export default function Administration() {
  const { s } = useLoaderData<typeof loader>();
  const [libelle, classes] = STATUT[s.statut];
  const n = (x: number) => `${x.toLocaleString("fr-FR")}${x >= s.plafond ? "+" : ""}`;
  const lignes: [string, string][] = [
    ["Dernière réunion", jour(s.derniereReunion, "Aucune")],
    ["Prochaine réunion", jour(s.prochaineReunion, "Aucune programmée")],
    ["Courses passées sans arrivée", n(s.arriveesEnRetard)],
    ["Arrivées à officialiser", n(s.aOfficialiser)],
    ["Résultats officiels sans classé", n(s.resultatsIncoherents)],
    ["Ratings calculés non publiés", n(s.ratingsEnAttente)],
  ];

  return (
    <div className="mx-auto max-w-5xl px-4 py-8">
      <nav className="mb-4 text-sm" aria-label="Fil d'Ariane">
        <Link to="/dashboard" className="text-blue-700 hover:underline">
          Mon espace
        </Link>
        <span aria-hidden="true"> / </span>
        <span className="text-gray-600">Administration</span>
      </nav>
      <h1 className="text-2xl font-bold text-gray-900 sm:text-3xl">Administration</h1>

      <section className={`mt-6 rounded-xl border p-4 ${classes}`} aria-labelledby="titre-supervision">
        <h2 id="titre-supervision" className="text-lg font-semibold">
          Supervision : {libelle}
        </h2>
        {s.alertes.length === 0 ? (
          <p className="mt-1 text-sm">Aucune alerte.</p>
        ) : (
          <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">
            {s.alertes.map((a) => (
              <li key={a.code}>{a.message}</li>
            ))}
          </ul>
        )}
      </section>

      <section className="mt-6">
        <h2 className="mb-3 text-lg font-semibold text-gray-900">État</h2>
        <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {lignes.map(([titre, valeur]) => (
            <div key={titre} className="rounded-xl border border-gray-200 bg-white p-4">
              <dt className="text-sm text-gray-600">{titre}</dt>
              <dd className="text-lg font-semibold text-gray-900">{valeur}</dd>
            </div>
          ))}
        </dl>
      </section>

      <nav className="mt-6 flex flex-wrap gap-3" aria-label="Outils">
        <Link to="/admin/courses" className="rounded-lg bg-blue-700 px-4 py-2 font-medium text-white hover:bg-blue-800">
          Saisie des courses
        </Link>
        <Link to="/admin/referentiels" className="rounded-lg border border-gray-300 bg-white px-4 py-2 font-medium text-gray-800 hover:border-blue-500">
          Chevaux, personnes et hippodromes
        </Link>
        <Link to="/admin/comptes" className="rounded-lg border border-gray-300 bg-white px-4 py-2 font-medium text-gray-800 hover:border-blue-500">
          Comptes
        </Link>
      </nav>
    </div>
  );
}
