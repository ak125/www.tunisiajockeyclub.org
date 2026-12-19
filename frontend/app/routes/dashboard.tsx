import { type LoaderFunctionArgs, Link, type MetaFunction, useLoaderData, useSearchParams } from "react-router";
import { Confirmation } from "~/components/admin/saisie";
import { lireApiPrivee } from "~/server/espace/api.server";
import { requireAuth } from "~/utils/auth.server";

export const meta: MetaFunction = () => [{ title: "Mon espace | Tunisia Jockey Club" }];

interface Apercu {
  overview: {
    totalHorses: number;
    totalJockeys: number;
    totalTrainers: number;
    totalOwners: number;
    totalRaces: number;
    totalInscriptions: number;
    totalResults: number;
    totalUsers: number;
  };
}

const LIBELLES_ROLE = { member: "Membre", operator: "Opérateur", admin: "Administrateur" } as const;

/**
 * Espace membre. Tout membre voit son compte ; opérateurs et administrateurs
 * voient en plus les volumes de la base. Rien n'est affiché qui ne vienne
 * de la base (l'ancien tableau de bord tirait ses chiffres au hasard).
 */
export async function loader({ request }: LoaderFunctionArgs) {
  const user = await requireAuth(request);
  const apercu =
    user.role === "member" ? null : (await lireApiPrivee<Apercu>(request, "/api/dashboard/data")).overview;
  return { user: { name: user.name, email: user.email, role: user.role }, apercu };
}

export default function MonEspace() {
  const { user, apercu } = useLoaderData<typeof loader>();
  const [recherche] = useSearchParams();
  return (
    <div className="mx-auto max-w-4xl px-4 py-8">
      <Confirmation message={recherche.get("fait") === "mot-de-passe" ? "Mot de passe changé." : null} />
      <h1 className="text-2xl font-bold text-gray-900 sm:text-3xl">Mon espace</h1>

      <section className="mt-6 rounded-xl border border-gray-200 bg-white p-4">
        <h2 className="mb-2 text-lg font-semibold text-gray-900">Mon compte</h2>
        <dl className="grid grid-cols-1 gap-2 text-sm sm:grid-cols-3">
          <div>
            <dt className="text-gray-600">Nom</dt>
            <dd className="font-medium text-gray-900">{user.name}</dd>
          </div>
          <div>
            <dt className="text-gray-600">Adresse électronique</dt>
            <dd className="break-all font-medium text-gray-900">{user.email}</dd>
          </div>
          <div>
            <dt className="text-gray-600">Rôle</dt>
            <dd className="font-medium text-gray-900">{LIBELLES_ROLE[user.role]}</dd>
          </div>
        </dl>
      </section>

      {apercu ? (
        <section className="mt-6">
          <h2 className="mb-3 text-lg font-semibold text-gray-900">Contenu de la base</h2>
          <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              ["Chevaux", apercu.totalHorses],
              ["Jockeys", apercu.totalJockeys],
              ["Entraîneurs", apercu.totalTrainers],
              ["Propriétaires", apercu.totalOwners],
              ["Courses", apercu.totalRaces],
              ["Engagements", apercu.totalInscriptions],
              ["Résultats", apercu.totalResults],
              ["Comptes", apercu.totalUsers],
            ].map(([libelle, n]) => (
              <div key={libelle} className="rounded-xl border border-gray-200 bg-white p-4">
                <dt className="text-sm text-gray-600">{libelle}</dt>
                <dd className="text-2xl font-bold text-gray-900">{Number(n).toLocaleString("fr-FR")}</dd>
              </div>
            ))}
          </dl>
        </section>
      ) : null}

      <nav className="mt-6 flex flex-wrap gap-3" aria-label="Raccourcis">
        <Link to="/courses" className="rounded-lg border border-gray-300 bg-white px-4 py-2 font-medium text-gray-800 hover:border-blue-500">
          Courses
        </Link>
        {user.role !== "member" ? (
          <Link to="/admin/courses" className="rounded-lg bg-blue-700 px-4 py-2 font-medium text-white hover:bg-blue-800">
            Saisie des courses
          </Link>
        ) : null}
        {user.role !== "member" ? (
          <Link
            to="/admin/referentiels"
            className="rounded-lg border border-gray-300 bg-white px-4 py-2 font-medium text-gray-800 hover:border-blue-500"
          >
            Chevaux, personnes et hippodromes
          </Link>
        ) : null}
        {user.role === "admin" ? (
          <Link
            to="/admin/comptes"
            className="rounded-lg border border-gray-300 bg-white px-4 py-2 font-medium text-gray-800 hover:border-blue-500"
          >
            Comptes
          </Link>
        ) : null}
        {user.role === "admin" ? (
          <Link to="/admin" className="rounded-lg bg-blue-700 px-4 py-2 font-medium text-white hover:bg-blue-800">
            Administration
          </Link>
        ) : null}
        <Link
          to="/mot-de-passe"
          className="rounded-lg border border-gray-300 bg-white px-4 py-2 font-medium text-gray-800 hover:border-blue-500"
        >
          Changer mon mot de passe
        </Link>
      </nav>
    </div>
  );
}
