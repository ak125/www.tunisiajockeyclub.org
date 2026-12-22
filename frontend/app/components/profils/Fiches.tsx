import { Link } from "react-router";
import { type FicheCheval, type FicheLicencie, type Participation } from "~/server/profils/profils.server";

const FORMAT_JOUR = new Intl.DateTimeFormat("fr-FR", { dateStyle: "long", timeZone: "UTC" });
const jour = (date: string | null) => (date ? FORMAT_JOUR.format(new Date(`${date}T00:00:00Z`)) : "Date non communiquée");

const SEXES: Record<string, string> = { male: "Mâle", femelle: "Femelle", hongre: "Hongre" };
const TYPES_LICENCE: Record<string, string> = { jockey: "Jockey", apprenti: "Apprenti jockey", entraineur: "Entraîneur" };

function Carte({ titre, children }: { titre: string; children: React.ReactNode }) {
  return (
    <section className="rounded-xl border border-gray-200 bg-white p-5" aria-label={titre}>
      <h2 className="mb-3 text-lg font-semibold text-gray-900">{titre}</h2>
      {children}
    </section>
  );
}

function Ligne({ libelle, valeur }: { libelle: string; valeur: React.ReactNode }) {
  return (
    <div className="flex justify-between gap-4 border-b border-gray-100 py-2 last:border-0">
      <dt className="text-gray-600">{libelle}</dt>
      <dd className="text-right text-gray-900">{valeur}</dd>
    </div>
  );
}

function Bilan({ bilan }: { bilan: FicheCheval["bilan"] }) {
  return (
    <dl className="grid grid-cols-3 gap-3 text-center">
      {[
        ["Courses officielles", bilan.courses],
        ["Victoires", bilan.victoires],
        ["Places (1 à 3)", bilan.places],
      ].map(([libelle, valeur]) => (
        <div key={libelle} className="rounded-lg bg-gray-50 p-3">
          <dt className="text-xs text-gray-600">{libelle}</dt>
          <dd className="text-2xl font-bold text-gray-900">{valeur}</dd>
        </div>
      ))}
    </dl>
  );
}

function resultat(p: Participation): string {
  if (p.statutCourse === "programmee") return p.issue === "non_partant" ? "Non-partant" : "Engagé";
  if (p.statutCourse === "declaree") return "Résultat à officialiser";
  if (p.issue === "non_partant") return "Non-partant";
  if (p.issue === "disqualifie") return "Disqualifié";
  if (p.issue === "non_classe") return "Non classé";
  if (p.place === null) return "—";
  return `${p.place}${p.place === 1 ? "er" : "e"}${p.exAequo ? " ex æquo" : ""}`;
}

/** Courses d'un cheval ou d'un licencié, les plus récentes d'abord. */
function Participations({ lignes, avecCheval }: { lignes: Participation[]; avecCheval: boolean }) {
  if (lignes.length === 0) return <p className="text-gray-600">Aucune course enregistrée.</p>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm">
        <thead className="text-gray-600">
          <tr>
            <th scope="col" className="py-2 pr-3 font-medium">Date</th>
            <th scope="col" className="py-2 pr-3 font-medium">Course</th>
            {avecCheval ? <th scope="col" className="py-2 pr-3 font-medium">Cheval</th> : null}
            <th scope="col" className="py-2 pr-3 font-medium">Jockey</th>
            <th scope="col" className="py-2 font-medium">Résultat</th>
            {avecCheval ? null : <th scope="col" className="py-2 pl-3 font-medium">Valeur course</th>}
          </tr>
        </thead>
        <tbody>
          {lignes.map((p) => (
            <tr key={`${p.courseId}-${p.chevalId}`} className="border-t border-gray-100">
              <td className="py-2 pr-3 whitespace-nowrap">{jour(p.date)}</td>
              <td className="py-2 pr-3">
                <Link to={`/races/${p.courseId}`} className="text-blue-700 underline">
                  {p.course}
                </Link>
                {p.hippodrome ? <span className="block text-xs text-gray-600">{p.hippodrome}, {p.distanceM} m</span> : null}
              </td>
              {avecCheval ? (
                <td className="py-2 pr-3">
                  <Link to={`/horse/${p.chevalId}`} className="text-blue-700 underline">
                    {p.cheval ?? "Inconnu"}
                  </Link>
                </td>
              ) : null}
              <td className="py-2 pr-3">
                {p.jockey?.licenceId ? (
                  <Link to={`/jockey/${p.jockey.licenceId}`} className="text-blue-700 underline">
                    {p.jockey.nom}
                  </Link>
                ) : (
                  (p.jockey?.nom ?? "—")
                )}
              </td>
              <td className="py-2 whitespace-nowrap">{resultat(p)}</td>
              {avecCheval ? null : (
                <td className="py-2 pl-3 whitespace-nowrap">{p.valeurCourse === null ? "—" : `${kilos(p.valeurCourse)} kg`}</td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Entete({ titre, sousTitre }: { titre: string; sousTitre: string | null }) {
  return (
    <header className="mb-6">
      <h1 className="text-3xl font-bold text-gray-900 sm:text-4xl">{titre}</h1>
      {sousTitre ? <p className="mt-1 text-gray-600">{sousTitre}</p> : null}
    </header>
  );
}

const kilos = (centiemes: number) =>
  (centiemes / 100).toLocaleString("fr-FR", { minimumFractionDigits: 0, maximumFractionDigits: 1 });

function RatingCheval({ rating, performances }: { rating: FicheCheval["rating"]; performances: number }) {
  return (
    <>
      {rating === null ? (
        <p className="text-gray-600">
          Pas encore de valeur : elle est publiée après 3 courses officielles avec une valeur course ({Math.min(performances, 3)} sur 3).
        </p>
      ) : (
        <dl>
          <Ligne libelle="Valeur handicap" valeur={<strong>{kilos(rating.valeurCentiemes)} kg</strong>} />
          <Ligne libelle="Depuis la course du" valeur={jour(rating.dateEffet)} />
        </dl>
      )}
      <p className="mt-2 text-sm text-gray-600">
        Calcul automatique selon le barème kilos par longueur de France Galop. Barème en attente de validation par le club.
      </p>
    </>
  );
}

export function FicheChevalPublique({ cheval: c }: { cheval: FicheCheval }) {
  const origine = [c.pere, c.mere].every(Boolean) ? `${c.pere} et ${c.mere}` : (c.pere ?? c.mere);
  return (
    <div className="mx-auto max-w-5xl">
      <Entete
        titre={c.nom}
        sousTitre={[c.sexe ? SEXES[c.sexe] : null, c.robe, c.race, c.actif ? null : "Retiré"].filter(Boolean).join(" · ") || null}
      />
      <div className="grid gap-4 md:grid-cols-2">
        <Carte titre="Identité">
          <dl>
            <Ligne libelle="Naissance" valeur={c.dateNaissance ? jour(c.dateNaissance) : "Non communiquée"} />
            <Ligne libelle="Pays de naissance" valeur={c.paysNaissance ?? "Non communiqué"} />
            <Ligne libelle="Origine (père et mère)" valeur={origine ?? "Non communiquée"} />
          </dl>
        </Carte>
        <Carte titre="Entourage">
          <dl>
            <Ligne libelle="Propriétaire" valeur={c.proprietaire?.nom ?? "Non communiqué"} />
            <Ligne
              libelle="Entraîneur"
              valeur={
                c.entraineur?.licenceId ? (
                  <Link to={`/trainer/${c.entraineur.licenceId}`} className="text-blue-700 underline">
                    {c.entraineur.nom}
                  </Link>
                ) : (
                  (c.entraineur?.nom ?? "Non communiqué")
                )
              }
            />
          </dl>
        </Carte>
      </div>
      <div className="mt-4 space-y-4">
        <Carte titre="Valeur handicap">
          <RatingCheval rating={c.rating} performances={c.courses.filter((p) => p.valeurCourse !== null).length} />
        </Carte>
        <Carte titre="Bilan">
          <Bilan bilan={c.bilan} />
        </Carte>
        <Carte titre="Courses">
          <Participations lignes={c.courses} avecCheval={false} />
        </Carte>
      </div>
    </div>
  );
}

export function FicheLicenciePublique({ licencie: l }: { licencie: FicheLicencie }) {
  return (
    <div className="mx-auto max-w-5xl">
      <Entete
        titre={l.nom}
        sousTitre={[TYPES_LICENCE[l.type] ?? l.type, l.licenceActive ? "Licence active" : "Licence inactive", l.saison ? `Saison ${l.saison}` : null]
          .filter(Boolean)
          .join(" · ")}
      />
      <div className="space-y-4">
        <Carte titre="Bilan">
          <Bilan bilan={l.bilan} />
        </Carte>
        {l.role === "entraineur" ? (
          <Carte titre="Chevaux à l'entraînement">
            {l.chevaux.length === 0 ? (
              <p className="text-gray-600">Aucun cheval actif enregistré.</p>
            ) : (
              <ul className="flex flex-wrap gap-2">
                {l.chevaux.map((c) => (
                  <li key={c.id}>
                    <Link to={`/horse/${c.id}`} className="inline-block rounded-full border border-gray-300 px-3 py-1 text-blue-700 hover:border-blue-500">
                      {c.nom}
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Carte>
        ) : null}
        <Carte titre="Courses">
          <Participations lignes={l.courses} avecCheval />
        </Carte>
      </div>
    </div>
  );
}
