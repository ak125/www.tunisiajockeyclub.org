import { AlertTriangle, ArrowRight } from "lucide-react";
import { data, Link, type MetaFunction, useLoaderData, useRevalidator } from "react-router";
import { CarteCourse } from "~/components/courses/CarteCourse";
import { lireAccueil } from "~/server/courses/liste-courses.server";
import { type LigneCourse } from "~/shared/courses/statuts";

export const meta: MetaFunction = () => [
  { title: "Tunisia Jockey Club | Courses hippiques en Tunisie" },
  {
    name: "description",
    content: "Programme des courses hippiques en Tunisie, résultats, chevaux et jockeys.",
  },
];

/**
 * Accueil. Tout ce qui s'affiche vient de la base (Convex) : courses à
 * venir, derniers résultats et chiffres. Une panne est annoncée comme telle,
 * jamais remplacée par des exemples.
 */
export async function loader() {
  const accueil = await lireAccueil();
  if (accueil.etat === "indisponible") {
    return data(accueil, { status: 503, headers: { "Retry-After": "30" } });
  }
  return accueil;
}

const FORMAT_NOMBRE = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0 });
const FORMAT_JOUR = new Intl.DateTimeFormat("fr-FR", {
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

export default function Accueil() {
  const accueil = useLoaderData<typeof loader>();
  const revalidator = useRevalidator();

  return (
    <div>
      <section className="bg-gradient-to-br from-green-800 to-green-950 text-white">
        <div className="mx-auto max-w-6xl px-4 py-10 sm:py-16">
          <h1 className="text-3xl font-bold sm:text-5xl">Tunisia Jockey Club</h1>
          <p className="mt-3 max-w-2xl text-lg text-green-50">
            Le programme des courses hippiques en Tunisie, les résultats, les chevaux et les jockeys.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link
              to="/courses?statut=a-venir"
              className="inline-flex items-center gap-2 rounded-lg bg-white px-4 py-2 font-semibold text-green-900 hover:bg-green-50"
            >
              Courses à venir <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
            <Link
              to="/courses?statut=terminees"
              className="inline-flex items-center gap-2 rounded-lg border border-white/60 px-4 py-2 font-semibold text-white hover:bg-white/10"
            >
              Résultats
            </Link>
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-6xl px-4 py-8">
        {accueil.etat === "indisponible" ? (
          <div className="rounded-xl border border-amber-200 bg-white p-6 text-center" role="alert">
            <AlertTriangle className="mx-auto mb-3 h-12 w-12 text-amber-500" aria-hidden="true" />
            <h2 className="mb-2 text-xl font-semibold text-gray-900">Les courses sont momentanément indisponibles</h2>
            <p className="mb-4 text-gray-600">
              Le programme ne peut pas être chargé pour le moment. Rien n'est affiché plutôt que des informations
              incertaines.
            </p>
            <button
              type="button"
              onClick={() => revalidator.revalidate()}
              disabled={revalidator.state === "loading"}
              className="rounded-lg bg-blue-700 px-4 py-2 font-medium text-white hover:bg-blue-800 disabled:opacity-60"
            >
              {revalidator.state === "loading" ? "Chargement…" : "Réessayer"}
            </button>
          </div>
        ) : (
          <>
            {accueil.chiffres ? (
              <section aria-labelledby="titre-chiffres" className="mb-10">
                <h2 id="titre-chiffres" className="mb-3 text-sm font-medium text-gray-600 first-letter:uppercase">
                  {FORMAT_JOUR.format(new Date(`${accueil.chiffres.jourTunis}T00:00:00Z`))}
                </h2>
                <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {[
                    ["Courses aujourd'hui", accueil.chiffres.coursesDuJour],
                    ["Courses à venir", accueil.chiffres.coursesAVenir],
                    ["Jockeys actifs", accueil.chiffres.jockeysActifs],
                    ["Chevaux actifs", accueil.chiffres.chevauxActifs],
                  ].map(([libelle, valeur]) => (
                    <div key={libelle} className="rounded-xl border border-gray-200 bg-white p-4">
                      <dt className="text-sm text-gray-600">{libelle}</dt>
                      <dd className="text-2xl font-bold text-gray-900">
                        {FORMAT_NOMBRE.format(Number(valeur))}
                        {Number(valeur) >= accueil.chiffres.plafond ? "+" : ""}
                      </dd>
                    </div>
                  ))}
                  {accueil.chiffres.dotationsAnnee !== null ? (
                    <div className="col-span-2 rounded-xl border border-gray-200 bg-white p-4 sm:col-span-4">
                      <dt className="text-sm text-gray-600">Dotations des courses {accueil.chiffres.annee}</dt>
                      <dd className="text-2xl font-bold text-gray-900">
                        {FORMAT_NOMBRE.format(accueil.chiffres.dotationsAnnee)} DT
                      </dd>
                    </div>
                  ) : null}
                </dl>
              </section>
            ) : null}

            <Section titre="Prochaines courses" lien="/courses?statut=a-venir" vide="Aucune course programmée pour le moment.">
              {accueil.aVenir}
            </Section>
            <Section titre="Derniers résultats" lien="/courses?statut=terminees" vide="Aucun résultat publié pour le moment.">
              {accueil.resultats}
            </Section>
          </>
        )}
      </div>
    </div>
  );
}

function Section({
  titre,
  lien,
  vide,
  children: courses,
}: {
  titre: string;
  lien: string;
  vide: string;
  children: LigneCourse[];
}) {
  return (
    <section className="mb-10">
      <div className="mb-3 flex items-baseline justify-between gap-4">
        <h2 className="text-xl font-bold text-gray-900">{titre}</h2>
        <Link to={lien} className="text-sm font-medium text-blue-700 hover:underline">
          Tout voir
        </Link>
      </div>
      {courses.length === 0 ? (
        <p className="rounded-xl border border-gray-200 bg-white p-4 text-gray-600">{vide}</p>
      ) : (
        <ul className="space-y-3">
          {courses.map((c) => (
            <li key={c.id}>
              <CarteCourse course={c} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
