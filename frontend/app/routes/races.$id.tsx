import { Calendar, Clock, MapPin, Users, Trophy, Medal, Target, AlertTriangle } from "lucide-react";
import { data, type LoaderFunctionArgs, type MetaFunction, useLoaderData, useRevalidator, Link } from "react-router";
import { lireFichePourPage } from "~/server/courses/fiche-course.server";
import { metaPage } from "~/shared/referencement/meta";

export async function loader({ params, request }: LoaderFunctionArgs) {
  const issue = await lireFichePourPage(params.id ?? "", undefined, request.signal);
  switch (issue.etat) {
    case "ok":
      return { etat: "ok" as const, course: issue.fiche.course, results: issue.fiche.results };
    case "introuvable":
      return data({ etat: "introuvable" as const }, { status: 404 });
    case "indisponible":
      return data({ etat: "indisponible" as const }, { status: 503, headers: { "Retry-After": "30" } });
  }
}

export const meta: MetaFunction<typeof loader> = ({ data: page }) => {
  if (page?.etat !== "ok") return metaPage(null, "");
  const { course } = page;
  const lieu = course.racecourse?.name ? ` à ${course.racecourse.name}` : "";
  const jour = course.date
    ? ` le ${new Date(course.date).toLocaleDateString("fr-FR", { timeZone: "Africa/Tunis", dateStyle: "long" })}`
    : "";
  return metaPage(course.name, `${course.name}${lieu}${jour} : partants et résultats.`);
};

export default function CourseDetail() {
  const page = useLoaderData<typeof loader>();
  const revalidator = useRevalidator();

  if (page.etat === "indisponible") {
    const enCours = revalidator.state === "loading";
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center px-4">
        <div className="text-center max-w-md" role="alert">
          <AlertTriangle className="h-16 w-16 text-amber-400 mx-auto mb-4" aria-hidden="true" />
          <h2 className="text-2xl font-bold text-gray-900 mb-2">Course momentanément indisponible</h2>
          <p className="text-gray-600 mb-6">
            Les informations de cette course ne peuvent pas être chargées pour le moment. Aucun résultat n'est affiché
            plutôt que des données incertaines.
          </p>
          <button
            type="button"
            onClick={() => revalidator.revalidate()}
            disabled={enCours}
            className="px-4 py-2 rounded-lg bg-blue-600 text-white font-medium hover:bg-blue-700 disabled:opacity-60"
          >
            {enCours ? "Chargement…" : "Réessayer"}
          </button>
          <div className="mt-4">
            <Link to="/courses" className="text-blue-600 hover:underline">
              Retour aux courses
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (page.etat === "introuvable") {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <Trophy className="h-16 w-16 text-gray-300 mx-auto mb-4" />
          <h2 className="text-2xl font-bold text-gray-900 mb-2">Course non trouvée</h2>
          <Link to="/courses" className="text-blue-600 hover:underline">
            Retour aux courses
          </Link>
        </div>
      </div>
    );
  }

  const { course, results } = page;
  // Podium seulement si les trois premiers sont 1, 2 et 3, seuls à leur place.
  const classes = results.filter((r) => !r.disqualifie);
  const podium =
    classes.length >= 3 &&
    [1, 2, 3].every((place, i) => classes[i]?.position === place && classes[i + 1]?.position !== place)
      ? classes.slice(0, 3)
      : null;
  const resultatsAttendus = course.status === "finished" && results.length === 0;

  const getCategoryColor = (category: string) => {
    switch (category) {
      case 'Groupe I': return 'bg-yellow-100 text-yellow-800 border-yellow-200';
      case 'Groupe II': return 'bg-orange-100 text-orange-800 border-orange-200'; 
      case 'Groupe III': return 'bg-purple-100 text-purple-800 border-purple-200';
      case 'Listed': return 'bg-blue-100 text-blue-800 border-blue-200';
      case 'Pur Sang Arabe': return 'bg-green-100 text-green-800 border-green-200';
      default: return 'bg-gray-100 text-gray-800 border-gray-200';
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'scheduled': return 'bg-green-100 text-green-800';
      case 'finished': return 'bg-blue-100 text-blue-800';
      case 'cancelled': return 'bg-red-100 text-red-800';
      default: return 'bg-gray-100 text-gray-800';
    }
  };

  const getPositionMedal = (position: number) => {
    switch (position) {
      case 1: return <Medal className="h-6 w-6 text-yellow-500" />;
      case 2: return <Medal className="h-6 w-6 text-gray-400" />;
      case 3: return <Medal className="h-6 w-6 text-yellow-600" />;
      default: return <Target className="h-5 w-5 text-gray-400" />;
    }
  };

  return (
    <div className="min-h-screen bg-gray-50">

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Breadcrumb */}
        <nav className="mb-8">
          <Link to="/courses" className="text-blue-600 hover:underline">
            ← Retour aux courses
          </Link>
        </nav>

        {/* Course Header */}
        <div className="bg-white rounded-xl shadow-lg p-8 mb-8">
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between">
            <div className="mb-6 lg:mb-0">
              <div className="flex items-center space-x-3 mb-4">
                <Trophy className="h-8 w-8 text-yellow-600" />
                <span className={`px-3 py-1 rounded-full text-sm font-medium border ${getCategoryColor(course.category || '')}`}>
                  {course.category}
                </span>
                <span className={`px-3 py-1 rounded-full text-sm font-medium ${getStatusColor(course.status)}`}>
                  {course.status === 'scheduled' ? 'Programmée' : 
                   course.status === 'finished' ? 'Terminée' : 
                   course.status}
                </span>
              </div>
              <h1 className="text-4xl font-bold text-gray-900 mb-4">
                {course.name}
              </h1>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-gray-600">
                <span className="flex items-center">
                  <Calendar className="h-5 w-5 mr-2" />
                  {course.date ? new Date(course.date).toLocaleDateString('fr-FR', { timeZone: 'Africa/Tunis' }) : 'Date à confirmer'}
                </span>
                <span className="flex items-center">
                  <Clock className="h-5 w-5 mr-2" />
                  {course.date ? new Date(course.date).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', timeZone: 'Africa/Tunis' }) : '—'}
                </span>
                <span className="flex items-center">
                  <MapPin className="h-5 w-5 mr-2" />
                  {course.racecourse?.name}
                </span>
                <span className="flex items-center">
                  <Users className="h-5 w-5 mr-2" />
                  {course.participantCount || course.maxRunners || 0} participants
                </span>
              </div>
            </div>
            <div className="text-center lg:text-right">
              <div className="text-3xl font-bold text-green-600 mb-2">
                {course.prizeMoney ? `${course.prizeMoney.toLocaleString()} TND` : 'Prix non défini'}
              </div>
              <p className="text-gray-600">Prix total</p>
            </div>
          </div>
        </div>

        {/* Course Details */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 mb-8">
          <div className="lg:col-span-2">
            <div className="bg-white rounded-xl shadow-lg p-6">
              <h2 className="text-2xl font-bold text-gray-900 mb-4">
                📋 Informations de la course
              </h2>
              <div className="space-y-4">
                <div className="flex justify-between">
                  <span className="font-medium text-gray-700">Distance:</span>
                  <span className="text-gray-900">{course.distance || course.distanceMeters}m</span>
                </div>
                <div className="flex justify-between">
                  <span className="font-medium text-gray-700">Hippodrome:</span>
                  <span className="text-gray-900">{course.racecourse?.name}</span>
                </div>
                <div className="flex justify-between">
                  <span className="font-medium text-gray-700">Localisation:</span>
                  <span className="text-gray-900">{course.racecourse?.location}</span>
                </div>
                <div className="flex justify-between">
                  <span className="font-medium text-gray-700">Type de course:</span>
                  <span className="text-gray-900">{course.raceType || 'Standard'}</span>
                </div>
                <div className="flex justify-between">
                  <span className="font-medium text-gray-700">Numéro de course:</span>
                  <span className="text-gray-900">Course {course.raceNumber}</span>
                </div>
                {course.conditions && (
                  <div className="pt-4 border-t border-gray-200">
                    <span className="font-medium text-gray-700">Conditions:</span>
                    <p className="text-gray-900 mt-2">{course.conditions}</p>
                  </div>
                )}
              </div>
            </div>
          </div>
          
          <div className="space-y-6">
            <div className="bg-white rounded-xl shadow-lg p-6">
              <h3 className="text-xl font-bold text-gray-900 mb-4">
                📊 Statistiques
              </h3>
              <div className="space-y-3">
                <div className="flex justify-between">
                  <span className="text-gray-600">Participants max:</span>
                  <span className="font-bold text-gray-900">{course.maxRunners || 0}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-600">Inscrits:</span>
                  <span className="font-bold text-green-600">{course.participantCount || 0}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-600">Dotation:</span>
                  <span className="font-bold text-green-600">{course.prizeMoney?.toLocaleString() || 'TBD'} TND</span>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Results Section */}
        {results && results.length > 0 && (
          <div className="bg-white rounded-xl shadow-lg p-8">
            <h2 className="text-3xl font-bold text-gray-900 mb-6 text-center">
              🏆 Résultats Officiels
            </h2>
            
            {/* Podium : seulement pour une arrivée simple 1, 2, 3 (sans ex æquo devant). */}
            {podium && (
              <div className="mb-8">
                <h3 className="text-xl font-bold text-gray-900 mb-4 text-center">🥇 Podium</h3>
                <div className="flex justify-center items-end space-x-2 sm:space-x-4 mb-8">
                  {/* 2e place */}
                  <div className="text-center">
                    <div className="bg-gray-100 h-24 w-24 sm:w-32 rounded-t-lg flex items-end justify-center pb-2">
                      <Medal className="h-8 w-8 text-gray-400" />
                    </div>
                    <div className="bg-gray-200 p-3 rounded-b-lg">
                      <div className="text-lg font-bold text-gray-900">{podium[1].horseName}</div>
                      <div className="text-sm text-gray-600">{podium[1].jockeyName}</div>
                      <div className="text-xs text-gray-500">{podium[1].gap}</div>
                    </div>
                  </div>

                  {/* 1ère place */}
                  <div className="text-center">
                    <div className="bg-yellow-100 h-32 w-28 sm:w-36 rounded-t-lg flex items-end justify-center pb-2">
                      <Medal className="h-10 w-10 text-yellow-500" />
                    </div>
                    <div className="bg-yellow-200 p-4 rounded-b-lg">
                      <div className="text-xl font-bold text-gray-900">{podium[0].horseName}</div>
                      <div className="text-sm text-gray-600">{podium[0].jockeyName}</div>
                      <div className="text-lg font-bold text-green-600">{podium[0].time || 'Gagnant'}</div>
                    </div>
                  </div>

                  {/* 3e place */}
                  <div className="text-center">
                    <div className="bg-orange-100 h-20 w-24 sm:w-32 rounded-t-lg flex items-end justify-center pb-2">
                      <Medal className="h-8 w-8 text-yellow-600" />
                    </div>
                    <div className="bg-orange-200 p-3 rounded-b-lg">
                      <div className="text-lg font-bold text-gray-900">{podium[2].horseName}</div>
                      <div className="text-sm text-gray-600">{podium[2].jockeyName}</div>
                      <div className="text-xs text-gray-500">{podium[2].gap}</div>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Full Results Table */}
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="bg-gray-50 border-b">
                    <th className="text-left py-3 px-4 font-semibold text-gray-900">Position</th>
                    <th className="text-left py-3 px-4 font-semibold text-gray-900">Cheval</th>
                    <th className="text-left py-3 px-4 font-semibold text-gray-900">Jockey</th>
                    <th className="text-left py-3 px-4 font-semibold text-gray-900">Temps</th>
                    <th className="text-left py-3 px-4 font-semibold text-gray-900">Écart</th>
                  </tr>
                </thead>
                <tbody>
                  {results.map((result, index) => (
                    <tr key={index} className={`border-b hover:bg-gray-50 ${!result.disqualifie && result.position <= 3 ? 'bg-yellow-50' : ''}`}>
                      <td className="py-4 px-4">
                        {result.disqualifie ? (
                          <span className="font-bold text-red-700" title="Disqualifié">D</span>
                        ) : (
                          <div className="flex items-center space-x-2">
                            {getPositionMedal(result.position)}
                            <span className="font-bold text-lg">{result.position}</span>
                          </div>
                        )}
                      </td>
                      <td className="py-4 px-4">
                        <div className="font-bold text-gray-900">{result.horseName}</div>
                      </td>
                      <td className="py-4 px-4">
                        <div className="text-gray-700">{result.jockeyName}</div>
                      </td>
                      <td className="py-4 px-4">
                        <div className="font-mono text-green-600 font-bold">
                          {result.time || '—'}
                        </div>
                      </td>
                      <td className="py-4 px-4">
                        <div className="text-gray-600">{result.gap}</div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {resultatsAttendus && (
          <div className="bg-white rounded-xl shadow-lg p-8 text-center mb-8">
            <Clock className="h-16 w-16 text-gray-300 mx-auto mb-4" aria-hidden="true" />
            <h3 className="text-xl font-bold text-gray-900 mb-2">Résultats pas encore publiés</h3>
            <p className="text-gray-600">La course est terminée ; les résultats officiels seront affichés dès leur publication.</p>
          </div>
        )}

        {/* No Results */}
        {course.status === 'scheduled' && (
          <div className="bg-white rounded-xl shadow-lg p-8 text-center">
            <Clock className="h-16 w-16 text-gray-300 mx-auto mb-4" />
            <h3 className="text-xl font-bold text-gray-900 mb-2">Course programmée</h3>
            <p className="text-gray-600">Les résultats seront disponibles après la course.</p>
          </div>
        )}
      </div>
    </div>
  );
}
