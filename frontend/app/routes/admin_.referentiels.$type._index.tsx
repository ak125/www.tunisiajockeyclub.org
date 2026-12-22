import { type LoaderFunctionArgs, Link, type MetaFunction, useLoaderData } from "react-router";
import { boutonPrincipal, FilArianeAdmin } from "~/components/admin/saisie";
import { listeFiches } from "~/server/admin/referentiels.server";
import { lire } from "~/server/convex/appel.server";
import { estType, LIBELLES } from "~/shared/admin/referentiels";
import { requireAuth } from "~/utils/auth.server";

export const meta: MetaFunction<typeof loader> = ({ data }) => [
  { title: `${data ? LIBELLES[data.type].pluriel : "Fiches"} | Tunisia Jockey Club` },
];

export async function loader({ request, context, params }: LoaderFunctionArgs) {
  await requireAuth({ request, context }, ["operator", "admin"]);
  const type = params.type;
  if (!estType(type)) throw new Response("Type de fiche inconnu", { status: 404 });
  return { type, lignes: await lire({ request, context }, (c) => listeFiches(c, type)) };
}

export default function ListeReferentiel() {
  const { type, lignes } = useLoaderData<typeof loader>();
  const l = LIBELLES[type];
  return (
    <div className="mx-auto max-w-4xl px-4 py-8">
      <FilArianeAdmin
        etapes={[{ libelle: "Chevaux, personnes et hippodromes", lien: "/admin/referentiels" }, { libelle: l.pluriel }]}
      />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold text-gray-900 sm:text-3xl">{l.pluriel}</h1>
        <Link to={`/admin/referentiels/${type}/nouveau`} className={boutonPrincipal}>
          {l.nouveau}
        </Link>
      </div>
      {lignes.length === 0 ? (
        <p className="mt-6 rounded-xl border border-gray-200 bg-white p-4 text-gray-700">Aucune fiche en base.</p>
      ) : (
        <ul className="mt-6 divide-y divide-gray-200 rounded-xl border border-gray-200 bg-white">
          {lignes.map((f) => (
            <li key={f.id}>
              <Link
                to={`/admin/referentiels/${type}/${f.id}`}
                className="flex flex-col gap-1 p-4 hover:bg-gray-50 sm:flex-row sm:items-center sm:justify-between"
              >
                <span>
                  <span className="font-medium text-gray-900">{f.libelle}</span>
                  {f.detail ? <span className="block text-sm text-gray-600">{f.detail}</span> : null}
                </span>
                {f.actif ? null : <span className="text-sm text-gray-600">Inactif</span>}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
