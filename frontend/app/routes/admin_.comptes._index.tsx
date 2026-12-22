import { api } from "@fafa/convex/convex/_generated/api";
import { type LoaderFunctionArgs, Link, type MetaFunction, useLoaderData } from "react-router";
import { boutonPrincipal, FilArianeAdmin } from "~/components/admin/saisie";
import { lire } from "~/server/convex/appel.server";
import { LIBELLES_ROLE } from "~/shared/admin/comptes";
import { requireAuth } from "~/utils/auth.server";

export const meta: MetaFunction = () => [{ title: "Comptes | Tunisia Jockey Club" }];

export async function loader({ request, context }: LoaderFunctionArgs) {
  await requireAuth({ request, context }, ["admin"]);
  return { comptes: await lire({ request, context }, (c) => c.query(api.comptes.liste, {})) };
}

export default function ListeComptes() {
  const { comptes } = useLoaderData<typeof loader>();
  return (
    <div className="mx-auto max-w-4xl px-4 py-8">
      <FilArianeAdmin etapes={[{ libelle: "Comptes" }]} />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold text-gray-900 sm:text-3xl">Comptes</h1>
        <Link to="/admin/comptes/nouveau" className={boutonPrincipal}>
          Nouveau compte
        </Link>
      </div>
      <p className="mt-2 text-sm text-gray-600">
        Un compte n'est jamais supprimé : désactivé, il ne peut plus se connecter et ses sessions sont fermées.
      </p>
      <ul className="mt-6 divide-y divide-gray-200 rounded-xl border border-gray-200 bg-white">
        {comptes.map((c) => (
          <li key={c.profilId}>
            <Link
              to={`/admin/comptes/${c.profilId}`}
              className="flex flex-col gap-1 p-4 hover:bg-gray-50 sm:flex-row sm:items-center sm:justify-between"
            >
              <span className="min-w-0">
                <span className="font-medium text-gray-900">{c.nomAffiche}</span>
                <span className="block break-all text-sm text-gray-600">{c.identifiant}</span>
              </span>
              <span className="text-sm text-gray-700">
                {LIBELLES_ROLE[c.role]}
                {c.actif ? "" : " · inactif"}
                {c.motDePasseProvisoire ? " · mot de passe provisoire" : ""}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
