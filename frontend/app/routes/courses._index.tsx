import { AlertTriangle, Calendar, MapPin, Trophy, Users } from "lucide-react";
import { data, Link, type LoaderFunctionArgs, type MetaFunction, useLoaderData, useRevalidator } from "react-router";
import { lireListeCourses } from "~/server/courses/liste-courses.server";
import { type FiltreStatut, STATUTS } from "~/shared/courses/statuts";

export const meta: MetaFunction = () => [
  { title: "Courses | Tunisia Jockey Club" },
  { name: "description", content: "Programme et résultats des courses hippiques en Tunisie." },
];

export async function loader({ request }: LoaderFunctionArgs) {
  const liste = await lireListeCourses(new URL(request.url));
  if (liste.etat === "indisponible") {
    return data(liste, { status: 503, headers: { "Retry-After": "30" } });
  }
  return liste;
}

const LIBELLES_STATUT: Record<string, string> = {
  scheduled: "À venir",
  completed: "Terminée",
  finished: "Terminée",
  cancelled: "Annulée",
};

// Heure de Tunis, quel que soit le fuseau du serveur ou du visiteur.
const FORMAT_DEPART = new Intl.DateTimeFormat("fr-FR", {
  dateStyle: "full",
  timeStyle: "short",
  timeZone: "Africa/Tunis",
});

function lienPage(page: number, filtre: FiltreStatut | null): string {
  const p = new URLSearchParams();
  if (filtre) p.set("statut", filtre);
  if (page > 1) p.set("page", String(page));
  const q = p.toString();
  return q ? `/courses?${q}` : "/courses";
}

export default function Courses() {
  const liste = useLoaderData<typeof loader>();
  const revalidator = useRevalidator();

  return (
    <main className="min-h-screen bg-gray-50">
      <div className="max-w-5xl mx-auto px-4 py-6 sm:py-10">
        <nav className="mb-4 text-sm" aria-label="Fil d'Ariane">
          <Link to="/" className="text-blue-700 hover:underline">
            Accueil
          </Link>
          <span aria-hidden="true"> / </span>
          <span className="text-gray-600">Courses</span>
        </nav>
        <h1 className="text-2xl sm:text-3xl font-bold text-gray-900 mb-4">Courses</h1>

        {liste.etat === "indisponible" ? (
          <div className="bg-white rounded-xl border border-amber-200 p-6 text-center" role="alert">
            <AlertTriangle className="h-12 w-12 text-amber-500 mx-auto mb-3" aria-hidden="true" />
            <h2 className="text-xl font-semibold text-gray-900 mb-2">Courses momentanément indisponibles</h2>
            <p className="text-gray-600 mb-4">
              Le programme ne peut pas être chargé pour le moment. Aucune course n'est affichée plutôt que des
              informations incertaines.
            </p>
            <button
              type="button"
              onClick={() => revalidator.revalidate()}
              disabled={revalidator.state === "loading"}
              className="px-4 py-2 rounded-lg bg-blue-700 text-white font-medium hover:bg-blue-800 disabled:opacity-60"
            >
              {revalidator.state === "loading" ? "Chargement…" : "Réessayer"}
            </button>
          </div>
        ) : (
          <>
            <nav className="flex flex-wrap gap-2 mb-6" aria-label="Filtrer les courses">
              {([null, ...Object.keys(STATUTS)] as (FiltreStatut | null)[]).map((f) => {
                const actif = f === liste.filtre;
                return (
                  <Link
                    key={f ?? "toutes"}
                    to={lienPage(1, f)}
                    aria-current={actif ? "page" : undefined}
                    className={`px-3 py-1.5 rounded-full text-sm font-medium border ${
                      actif ? "bg-blue-700 text-white border-blue-700" : "bg-white text-gray-700 border-gray-300 hover:border-blue-500"
                    }`}
                  >
                    {f ? STATUTS[f].libelle : "Toutes"}
                  </Link>
                );
              })}
            </nav>

            {liste.courses.length === 0 ? (
              <p className="bg-white rounded-xl border p-6 text-center text-gray-600">
                Aucune course {liste.filtre ? `« ${STATUTS[liste.filtre].libelle.toLowerCase()} »` : ""} pour le moment.
              </p>
            ) : (
              <ul className="space-y-3">
                {liste.courses.map((c) => (
                  <li key={c.id}>
                    <Link
                      to={`/races/${c.id}`}
                      className="block bg-white rounded-xl border p-4 hover:border-blue-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <h2 className="text-lg font-semibold text-gray-900">
                          {c.numero !== null ? `${c.numero}. ` : ""}
                          {c.nom}
                        </h2>
                        <span className="text-xs font-medium px-2 py-1 rounded-full bg-gray-100 text-gray-800">
                          {LIBELLES_STATUT[c.statut] ?? c.statut}
                        </span>
                      </div>
                      <dl className="mt-2 grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1 text-sm text-gray-700">
                        <div className="flex items-center gap-2">
                          <Calendar className="h-4 w-4 shrink-0" aria-hidden="true" />
                          <dt className="sr-only">Départ</dt>
                          <dd>{c.depart ? FORMAT_DEPART.format(new Date(c.depart)) : "Date non communiquée"}</dd>
                        </div>
                        {c.hippodrome ? (
                          <div className="flex items-center gap-2">
                            <MapPin className="h-4 w-4 shrink-0" aria-hidden="true" />
                            <dt className="sr-only">Hippodrome</dt>
                            <dd>{c.hippodrome}</dd>
                          </div>
                        ) : null}
                        <div className="flex items-center gap-2">
                          <Users className="h-4 w-4 shrink-0" aria-hidden="true" />
                          <dt className="sr-only">Partants</dt>
                          <dd>
                            {c.partants} partant{c.partants > 1 ? "s" : ""}
                            {c.distanceMetres ? ` · ${c.distanceMetres} m` : ""}
                          </dd>
                        </div>
                        {c.gagnant ? (
                          <div className="flex items-center gap-2">
                            <Trophy className="h-4 w-4 shrink-0" aria-hidden="true" />
                            <dt className="sr-only">Gagnant</dt>
                            <dd>{c.gagnant}</dd>
                          </div>
                        ) : null}
                      </dl>
                    </Link>
                  </li>
                ))}
              </ul>
            )}

            {liste.pages > 1 ? (
              <nav className="flex items-center justify-between mt-6 text-sm" aria-label="Pagination">
                {liste.page > 1 ? (
                  <Link to={lienPage(liste.page - 1, liste.filtre)} className="text-blue-700 hover:underline">
                    ← Précédentes
                  </Link>
                ) : (
                  <span />
                )}
                <span className="text-gray-600">
                  Page {liste.page} sur {liste.pages}
                </span>
                {liste.page < liste.pages ? (
                  <Link to={lienPage(liste.page + 1, liste.filtre)} className="text-blue-700 hover:underline">
                    Suivantes →
                  </Link>
                ) : (
                  <span />
                )}
              </nav>
            ) : null}
          </>
        )}
      </div>
    </main>
  );
}
