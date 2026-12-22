import { Calendar, MapPin, Trophy, Users } from "lucide-react";
import { Link } from "react-router";
import { LIBELLES_STATUT, type LigneCourse } from "~/shared/courses/statuts";

// Heure de Tunis, quel que soit le fuseau du serveur ou du visiteur.
const FORMAT_DEPART = new Intl.DateTimeFormat("fr-FR", {
  dateStyle: "full",
  timeStyle: "short",
  timeZone: "Africa/Tunis",
});
const FORMAT_JOUR = new Intl.DateTimeFormat("fr-FR", { dateStyle: "full", timeZone: "Africa/Tunis" });

export function CarteCourse({ course: c }: { course: LigneCourse }) {
  return (
    <Link
      to={`/races/${c.id}`}
      className="block rounded-xl border border-gray-200 bg-white p-4 hover:border-blue-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h3 className="text-lg font-semibold text-gray-900">
          {c.numero !== null ? `${c.numero}. ` : ""}
          {c.nom}
        </h3>
        <span className="rounded-full bg-gray-100 px-2 py-1 text-xs font-medium text-gray-800">
          {LIBELLES_STATUT[c.statut] ?? c.statut}
        </span>
      </div>
      <dl className="mt-2 grid grid-cols-1 gap-x-6 gap-y-1 text-sm text-gray-700 sm:grid-cols-2">
        <div className="flex items-center gap-2">
          <Calendar className="h-4 w-4 shrink-0" aria-hidden="true" />
          <dt className="sr-only">Départ</dt>
          <dd>
            {c.depart
              ? (c.sansHeure ? FORMAT_JOUR : FORMAT_DEPART).format(new Date(c.depart))
              : "Date non communiquée"}
          </dd>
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
  );
}
