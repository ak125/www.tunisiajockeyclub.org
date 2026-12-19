import {
  type ActionFunctionArgs,
  Form,
  Link,
  type LoaderFunctionArgs,
  type MetaFunction,
  redirect,
  useActionData,
  useLoaderData,
  useNavigation,
} from "react-router";
import { FormulaireCourse } from "~/components/admin/FormulaireCourse";
import { boutonSecondaire, Confirmation, FilAriane, ListeErreurs } from "~/components/admin/saisie";
import { SaisieArrivee } from "~/components/admin/SaisieArrivee";
import { SaisiePartants } from "~/components/admin/SaisiePartants";
import {
  lireFormulaireArrivee,
  lireFormulaireCourse,
  lireFormulairePartants,
} from "~/server/admin/saisie-courses.server";
import { ecrireApiPrivee, lireApiPrivee } from "~/server/espace/api.server";
import { type CourseDetail, LIBELLES_STATUT, type Referentiels } from "~/shared/admin/saisie-courses";
import { requireAuth } from "~/utils/auth.server";

export const meta: MetaFunction<typeof loader> = ({ data }) => [
  { title: `${data?.course.nom ?? "Course"} | Saisie des courses | Tunisia Jockey Club` },
];

export async function loader({ request, params }: LoaderFunctionArgs) {
  await requireAuth(request, ["operator", "admin"]);
  const id = encodeURIComponent(params.id ?? "");
  const [course, referentiels] = await Promise.all([
    lireApiPrivee<CourseDetail>(request, `/api/admin/courses/${id}`),
    lireApiPrivee<Referentiels>(request, "/api/admin/courses/referentiels"),
  ]);
  const fait = new URL(request.url).searchParams.get("fait");
  return { course, referentiels, confirmation: fait ? (CONFIRMATIONS[fait] ?? null) : null };
}

const CONFIRMATIONS: Record<string, string> = {
  creee: "Course créée. Inscrivez maintenant ses partants.",
  fiche: "Fiche de la course enregistrée.",
  partants: "Partants enregistrés.",
  arrivee: "Arrivée enregistrée : la course apparaît maintenant comme courue.",
  correction: "Correction enregistrée et ajoutée à l'historique.",
  annulee: "Course annulée.",
  retablie: "Course rétablie.",
};

export async function action({ request, params }: ActionFunctionArgs) {
  await requireAuth(request, ["operator", "admin"]);
  const id = encodeURIComponent(params.id ?? "");
  const f = await request.formData();
  const intent = f.get("intent");
  const base = `/api/admin/courses/${id}`;

  if (intent === "fiche") {
    const r = await ecrireApiPrivee(request, "PATCH", base, lireFormulaireCourse(f));
    return r.ok ? redirect(`/admin/courses/${id}?fait=fiche#fiche`) : { intent, erreurs: r.erreurs };
  }
  if (intent === "annuler" || intent === "retablir") {
    const statut = intent === "annuler" ? "cancelled" : "scheduled";
    const r = await ecrireApiPrivee(request, "PATCH", base, { statut });
    return r.ok
      ? redirect(`/admin/courses/${id}?fait=${intent === "annuler" ? "annulee" : "retablie"}`)
      : { intent, erreurs: r.erreurs };
  }
  if (intent === "partants") {
    const r = await ecrireApiPrivee(request, "PUT", `${base}/partants`, lireFormulairePartants(f));
    return r.ok ? redirect(`/admin/courses/${id}?fait=partants#partants`) : { intent, erreurs: r.erreurs };
  }
  if (intent === "arrivee") {
    const r = await ecrireApiPrivee<{ correction: boolean }>(request, "PUT", `${base}/arrivee`, lireFormulaireArrivee(f));
    return r.ok
      ? redirect(`/admin/courses/${id}?fait=${r.donnees.correction ? "correction" : "arrivee"}#arrivee`)
      : { intent, erreurs: r.erreurs };
  }
  return { intent: null, erreurs: ["Action inconnue."] };
}

const FORMAT_JOUR = new Intl.DateTimeFormat("fr-FR", { dateStyle: "full", timeZone: "UTC" });
const FORMAT_INSTANT = new Intl.DateTimeFormat("fr-FR", { dateStyle: "short", timeStyle: "short", timeZone: "Africa/Tunis" });

export default function SaisieCourse() {
  const { course, referentiels, confirmation } = useLoaderData<typeof loader>();
  const reponse = useActionData<typeof action>();
  const navigation = useNavigation();
  const envoi = navigation.state === "submitting" ? navigation.formData?.get("intent") : null;
  const erreursDe = (intent: string) => (reponse?.intent === intent ? reponse.erreurs : undefined);

  const terminee = course.statut === "completed" || course.statut === "finished";
  const annulee = course.statut === "cancelled";
  const courue = new Date(course.depart) <= new Date();
  const arriveeSaisie = course.arrivee.length > 0;

  return (
    <div className="mx-auto max-w-5xl px-4 py-8">
      <FilAriane courant={`C${course.numero} · ${course.nom}`} />
      <h1 className="text-2xl font-bold text-gray-900 sm:text-3xl">
        C{course.numero} · {course.nom}
      </h1>
      <p className="mt-1 text-gray-700">
        {FORMAT_JOUR.format(new Date(`${course.date}T00:00:00Z`))} à {course.heure.replace(":", " h ")} · {course.hippodrome} ·{" "}
        <span className="font-medium">{LIBELLES_STATUT[course.statut] ?? course.statut}</span>
      </p>
      <div className="mt-4">
        <Confirmation message={confirmation} />
        <ListeErreurs erreurs={reponse?.intent === null || reponse?.intent === "annuler" || reponse?.intent === "retablir" ? reponse.erreurs : undefined} />
      </div>

      <section id="fiche" className="mt-6 rounded-xl border border-gray-200 bg-gray-50 p-4" aria-labelledby="titre-fiche">
        <h2 id="titre-fiche" className="mb-3 text-lg font-semibold text-gray-900">
          Fiche de la course
        </h2>
        <ListeErreurs erreurs={erreursDe("fiche")} />
        <FormulaireCourse
          hippodromes={referentiels.hippodromes}
          course={course}
          verrouille={terminee}
          intent="fiche"
          enCours={envoi === "fiche"}
        />
        {!terminee ? (
          <Form method="post" className="mt-4 border-t border-gray-200 pt-4">
            <input type="hidden" name="intent" value={annulee ? "retablir" : "annuler"} />
            <button type="submit" className={boutonSecondaire} disabled={envoi != null}>
              {annulee ? "Rétablir la course" : "Annuler la course"}
            </button>
          </Form>
        ) : null}
      </section>

      <section id="partants" className="mt-6 rounded-xl border border-gray-200 bg-gray-50 p-4" aria-labelledby="titre-partants">
        <h2 id="titre-partants" className="mb-1 text-lg font-semibold text-gray-900">
          Partants
        </h2>
        <p className="mb-3 text-sm text-gray-600">
          {terminee
            ? "Arrivée saisie : les partants ne changent plus."
            : annulee
              ? "Course annulée : rétablissez-la pour modifier ses partants."
              : "Enregistrer remplace la liste : un cheval retiré est désinscrit."}
        </p>
        <ListeErreurs erreurs={erreursDe("partants")} />
        {referentiels.chevaux.length === 0 ? (
          <p className="text-sm text-amber-900">
            Aucun cheval actif en base :{" "}
            <Link to="/admin/referentiels/chevaux/nouveau" className="font-medium underline">
              enregistrer un cheval
            </Link>
            .
          </p>
        ) : (
          <SaisiePartants
            partants={course.partants}
            referentiels={referentiels}
            modifiable={!terminee && !annulee}
            enCours={envoi === "partants"}
          />
        )}
      </section>

      <section id="arrivee" className="mt-6 rounded-xl border border-gray-200 bg-gray-50 p-4" aria-labelledby="titre-arrivee">
        <h2 id="titre-arrivee" className="mb-3 text-lg font-semibold text-gray-900">
          Arrivée
        </h2>
        <ListeErreurs erreurs={erreursDe("arrivee")} />
        {annulee ? (
          <p className="text-sm text-gray-700">Course annulée : pas d'arrivée.</p>
        ) : !courue ? (
          <p className="text-sm text-gray-700">L'arrivée se saisit une fois la course courue.</p>
        ) : course.partants.filter((p) => !p.nonPartant).length === 0 ? (
          <p className="text-sm text-gray-700">Inscrivez d'abord les partants.</p>
        ) : (
          <SaisieArrivee
            partants={course.partants}
            arrivee={course.arrivee}
            correction={arriveeSaisie}
            enCours={envoi === "arrivee"}
          />
        )}

        {course.historique.length > 0 ? (
          <div className="mt-6">
            <h3 className="text-base font-semibold text-gray-900">Historique de l'arrivée</h3>
            <ul className="mt-2 space-y-1 text-sm text-gray-700">
              {course.historique.map((h) => (
                <li key={h.date}>
                  {FORMAT_INSTANT.format(new Date(h.date))} · {h.auteur} ·{" "}
                  {h.correction ? `correction : ${h.motif}` : "première saisie"}
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </section>
    </div>
  );
}
