import { type LoaderFunctionArgs, Link, type MetaFunction, useLoaderData } from "react-router";
import { lireApiPrivee } from "~/server/espace/api.server";
import { requireAuth } from "~/utils/auth.server";

export const meta: MetaFunction = () => [{ title: "Administration | Tunisia Jockey Club" }];

interface Alerte {
  code: string;
  gravite: string;
  message: string;
  valeur: number | string | null;
  seuil: number | string | null;
}
interface Supervision {
  statut: string;
  alertes: Alerte[];
  etat: {
    heure: string;
    base: { ok: boolean; latenceMs: number | null };
    http: { fenetreMinutes: number; requetes: number; tauxErreurPct: number; p95Ms: number | null };
    metier: {
      courses: { derniereCourse: string | null; prochaineCourse: string | null; resultatsEnRetard: number; arriveesIncoherentes: number };
      ratings: { chevauxAvecRating: number; enAttenteDeValidation: number };
      sauvegarde: { configuree: boolean; derniere: string | null; reussie: boolean | null; ageHeures: number | null };
    };
  };
}
interface ListeRatings {
  horses: { id: string; name: string; rating: number | null }[];
}

/**
 * Administration : supervision et ratings, lus dans l'API (réservée aux
 * administrateurs, vérifié par le serveur). Les anciennes pages
 * d'administration affichaient des données inventées : elles sont retirées
 * (voir docs/PAGES.md).
 */
export async function loader({ request }: LoaderFunctionArgs) {
  await requireAuth(request, ["admin"]);
  const [supervision, ratings] = await Promise.all([
    lireApiPrivee<Supervision>(request, "/api/monitoring/alertes"),
    lireApiPrivee<ListeRatings>(request, "/api/ratings/list"),
  ]);
  return { supervision, ratings: ratings.horses ?? [] };
}

const STATUT = {
  ok: ["Tout va bien", "bg-green-50 text-green-900 border-green-200"],
  attention: ["Attention", "bg-amber-50 text-amber-900 border-amber-200"],
  critique: ["Critique", "bg-red-50 text-red-900 border-red-200"],
} as const;

const FORMAT_HEURE = new Intl.DateTimeFormat("fr-FR", { dateStyle: "short", timeStyle: "short", timeZone: "Africa/Tunis" });
// Jour civil AAAA-MM-JJ (sans heure) : formaté en UTC pour ne pas changer de jour.
const FORMAT_JOUR = new Intl.DateTimeFormat("fr-FR", { dateStyle: "long", timeZone: "UTC" });
const jour = (j: string | null, vide: string) => (j ? FORMAT_JOUR.format(new Date(`${j}T00:00:00Z`)) : vide);

export default function Administration() {
  const { supervision: s, ratings } = useLoaderData<typeof loader>();
  const [libelle, classes] = STATUT[s.statut as keyof typeof STATUT] ?? [s.statut, "bg-gray-50 text-gray-900 border-gray-200"];
  const m = s.etat.metier;
  const sauvegarde = m.sauvegarde.derniere
    ? `${FORMAT_HEURE.format(new Date(m.sauvegarde.derniere))} (${m.sauvegarde.reussie ? "réussie" : "échec"})`
    : m.sauvegarde.configuree
      ? "Aucune sauvegarde enregistrée"
      : "Non configurée";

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
        <p className="text-sm">Mesure du {FORMAT_HEURE.format(new Date(s.etat.heure))}</p>
        {s.alertes.length > 0 ? (
          <ul className="mt-3 list-disc space-y-1 pl-5 text-sm">
            {s.alertes.map((a) => (
              <li key={a.code}>
                <span className="font-medium">{a.message}</span> (valeur {String(a.valeur)}, seuil {String(a.seuil)})
              </li>
            ))}
          </ul>
        ) : null}
      </section>

      <section className="mt-6">
        <h2 className="mb-3 text-lg font-semibold text-gray-900">État</h2>
        <dl className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
          {[
            ["Base de données", s.etat.base.ok ? `Joignable (${s.etat.base.latenceMs ?? "?"} ms)` : "Injoignable"],
            [
              `Requêtes (${s.etat.http.fenetreMinutes} dernières minutes)`,
              `${s.etat.http.requetes}, ${s.etat.http.tauxErreurPct} % d'erreurs, p95 ${s.etat.http.p95Ms ?? "?"} ms`,
            ],
            ["Dernière course", jour(m.courses.derniereCourse, "Aucune")],
            ["Prochaine course", jour(m.courses.prochaineCourse, "Aucune programmée")],
            ["Courses sans arrivée après 48 h", String(m.courses.resultatsEnRetard)],
            ["Arrivées incohérentes", String(m.courses.arriveesIncoherentes)],
            ["Dernière sauvegarde", sauvegarde],
          ].map(([k, v]) => (
            <div key={k} className="rounded-xl border border-gray-200 bg-white p-3">
              <dt className="text-gray-600">{k}</dt>
              <dd className="font-medium text-gray-900">{v}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="mt-6">
        <h2 className="text-lg font-semibold text-gray-900">Ratings en base</h2>
        <p className="mb-3 text-sm text-gray-600">
          Calcul simplifié, non validé par le club : à ne pas publier en l'état.
        </p>
        {ratings.length === 0 ? (
          <p className="rounded-xl border border-gray-200 bg-white p-4 text-gray-600">Aucun rating enregistré.</p>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-gray-200 bg-white">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 text-left">
                <tr>
                  <th scope="col" className="px-4 py-2 font-semibold">Cheval</th>
                  <th scope="col" className="px-4 py-2 text-right font-semibold">Rating</th>
                </tr>
              </thead>
              <tbody>
                {ratings.map((h) => (
                  <tr key={h.id} className="border-t border-gray-100">
                    <td className="px-4 py-2">
                      <Link to={`/horse/${h.id}`} className="text-blue-700 hover:underline">
                        {h.name}
                      </Link>
                    </td>
                    <td className="px-4 py-2 text-right tabular-nums">{h.rating ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
