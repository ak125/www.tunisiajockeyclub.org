import { type LoaderFunctionArgs, Link, type MetaFunction } from "react-router";
import { FilArianeAdmin } from "~/components/admin/saisie";
import { LIBELLES, TYPES } from "~/shared/admin/referentiels";
import { requireAuth } from "~/utils/auth.server";

export const meta: MetaFunction = () => [{ title: "Chevaux, personnes et hippodromes | Tunisia Jockey Club" }];

export async function loader({ request }: LoaderFunctionArgs) {
  await requireAuth(request, ["operator", "admin"]);
  return null;
}

export default function Referentiels() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-8">
      <FilArianeAdmin etapes={[{ libelle: "Chevaux, personnes et hippodromes" }]} />
      <h1 className="text-2xl font-bold text-gray-900 sm:text-3xl">Chevaux, personnes et hippodromes</h1>
      <p className="mt-2 text-sm text-gray-600">
        Les fiches utilisées par la saisie des courses. Une fiche n'est jamais supprimée, car une course peut la citer :
        un cheval ou une personne qui ne court plus est désactivé.
      </p>
      <ul className="mt-6 grid gap-3 sm:grid-cols-2">
        {TYPES.map((t) => (
          <li key={t}>
            <Link
              to={`/admin/referentiels/${t}`}
              className="block rounded-xl border border-gray-200 bg-white p-4 font-medium text-gray-900 hover:border-blue-600"
            >
              {LIBELLES[t].pluriel}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
