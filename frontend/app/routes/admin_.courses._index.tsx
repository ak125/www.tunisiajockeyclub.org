import { api } from "@fafa/convex/convex/_generated/api";
import { type LoaderFunctionArgs, Link, type MetaFunction, useLoaderData } from "react-router";
import { boutonPrincipal, boutonSecondaire, FilAriane } from "~/components/admin/saisie";
import { lire } from "~/server/convex/appel.server";
import { LIBELLES_STATUT } from "~/shared/admin/saisie-courses";
import { requireAuth } from "~/utils/auth.server";

export const meta: MetaFunction = () => [{ title: "Saisie des courses | Tunisia Jockey Club" }];

export async function loader({ request, context }: LoaderFunctionArgs) {
  await requireAuth({ request, context }, ["operator", "admin"]);
  return { courses: await lire({ request, context }, (c) => c.query(api.saisie.listeCourses, {})) };
}

// Jour civil AAAA-MM-JJ : formaté en UTC pour ne pas changer de jour.
const FORMAT_JOUR = new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium", timeZone: "UTC" });

export default function ListeSaisieCourses() {
  const { courses } = useLoaderData<typeof loader>();
  return (
    <div className="mx-auto max-w-5xl px-4 py-8">
      <FilAriane />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold text-gray-900 sm:text-3xl">Saisie des courses</h1>
        <div className="flex flex-wrap gap-2">
          <Link to="/admin/referentiels" className={boutonSecondaire}>
            Chevaux, personnes et hippodromes
          </Link>
          <Link to="/admin/courses/nouvelle" className={boutonPrincipal}>
            Nouvelle course
          </Link>
        </div>
      </div>
      <p className="mt-2 text-sm text-gray-600">
        Programmez une course, inscrivez ses partants, puis saisissez l'arrivée une fois la course courue.
        Chaque arrivée enregistrée, et chaque correction, est conservée dans l'historique de la course.
      </p>

      {courses.length === 0 ? (
        <p className="mt-6 rounded-xl border border-gray-200 bg-white p-4 text-gray-700">Aucune course en base.</p>
      ) : (
        <ul className="mt-6 divide-y divide-gray-200 rounded-xl border border-gray-200 bg-white">
          {courses.map((c) => (
            <li key={c.id}>
              <Link
                to={`/admin/courses/${c.id}`}
                className="flex flex-col gap-1 p-4 hover:bg-gray-50 sm:flex-row sm:items-center sm:justify-between"
              >
                <span>
                  <span className="font-medium text-gray-900">
                    C{c.numero} · {c.nom}
                  </span>
                  <span className="block text-sm text-gray-600">
                    {FORMAT_JOUR.format(new Date(`${c.date}T00:00:00Z`))}
                    {c.heure ? ` à ${c.heure.replace(":", " h ")}` : ""} · {c.hippodrome ?? "Hippodrome inconnu"}
                  </span>
                </span>
                <span className="text-sm text-gray-700">
                  {c.partants} partant{c.partants > 1 ? "s" : ""} · {LIBELLES_STATUT[c.statut]}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
