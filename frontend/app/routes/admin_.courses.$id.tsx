import { api } from "@fafa/convex/convex/_generated/api";
import  { type Id } from "@fafa/convex/convex/_generated/dataModel";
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
import { boutonPrincipal, boutonSecondaire, Confirmation, FilAriane, ListeErreurs } from "~/components/admin/saisie";
import { SaisieArrivee } from "~/components/admin/SaisieArrivee";
import { SaisiePartants } from "~/components/admin/SaisiePartants";
import {
  lireFormulaireArrivee,
  lireFormulaireCourse,
  lireFormulairePartants,
} from "~/server/admin/saisie-courses.server";
import { ecrire, lire } from "~/server/convex/appel.server";
import { type CourseDetail, LIBELLES_DECISION, LIBELLES_STATUT } from "~/shared/admin/saisie-courses";
import { requireAuth } from "~/utils/auth.server";

export const meta: MetaFunction<typeof loader> = ({ data }) => [
  { title: `${data?.course.nom ?? "Course"} | Saisie des courses | Tunisia Jockey Club` },
];

/** Départ passé (heure de Tunis, UTC+1 toute l'année) ; sans heure, la journée entière. */
function estCourue(c: Pick<CourseDetail, "date" | "heureDepart">, maintenant = Date.now()) {
  if (!c.date) return false;
  return Date.parse(`${c.date}T${c.heureDepart ?? "23:59"}:00+01:00`) <= maintenant;
}

const CONFIRMATIONS: Record<string, string> = {
  creee: "Course créée. Inscrivez maintenant ses partants.",
  fiche: "Fiche de la course enregistrée.",
  partants: "Partants enregistrés.",
  arrivee: "Arrivée enregistrée. Vérifiez-la, puis officialisez le résultat.",
  officielle: "Résultat officialisé : seul un administrateur peut encore le corriger.",
  correction: "Correction enregistrée et ajoutée à l'historique.",
  annulee: "Course annulée.",
  retablie: "Course rétablie.",
};

export async function loader({ request, context, params }: LoaderFunctionArgs) {
  const user = await requireAuth({ request, context }, ["operator", "admin"]);
  const { course, choix } = await lire({ request, context }, async (c) => {
    const [course, choix] = await Promise.all([
      c.query(api.saisie.course, { courseId: params.id ?? "" }),
      c.query(api.saisie.choix, {}),
    ]);
    return { course, choix };
  });
  if (course === null) throw new Response("Course introuvable", { status: 404 });
  const fait = new URL(request.url).searchParams.get("fait");
  return {
    course,
    choix,
    courue: estCourue(course),
    peutCorriger: user.role === "admin",
    confirmation: fait ? (CONFIRMATIONS[fait] ?? null) : null,
  };
}

export async function action({ request, context, params }: ActionFunctionArgs) {
  const args = { request, context };
  await requireAuth(args, ["operator", "admin"]);
  const courseId = (params.id ?? "") as Id<"courses">;
  const page = `/admin/courses/${encodeURIComponent(courseId)}`;
  const f = await request.formData();
  const intent = typeof f.get("intent") === "string" ? (f.get("intent") as string) : null;

  if (intent === "fiche") {
    const lu = lireFormulaireCourse(f);
    if (!lu.ok) return { intent, erreurs: lu.erreurs };
    const r = await ecrire(args, (c) => c.mutation(api.saisie.modifierCourse, { courseId, ...lu.valeurs }));
    return r.ok ? redirect(`${page}?fait=fiche#fiche`) : { intent, erreurs: r.erreurs };
  }
  if (intent === "annuler" || intent === "retablir") {
    const r = await ecrire(args, (c) =>
      c.mutation(intent === "annuler" ? api.saisie.annulerCourse : api.saisie.retablirCourse, { courseId }),
    );
    return r.ok ? redirect(`${page}?fait=${intent === "annuler" ? "annulee" : "retablie"}`) : { intent, erreurs: r.erreurs };
  }
  if (intent === "partants") {
    const lu = lireFormulairePartants(f);
    if (!lu.ok) return { intent, erreurs: lu.erreurs };
    const r = await ecrire(args, (c) => c.mutation(api.saisie.enregistrerPartants, { courseId, ...lu.valeurs }));
    return r.ok ? redirect(`${page}?fait=partants#partants`) : { intent, erreurs: r.erreurs };
  }
  if (intent === "arrivee" || intent === "correction") {
    // Les lignes suivent les partants enregistrés, relus au moment de l'envoi.
    const course = await lire(args, (c) => c.query(api.saisie.course, { courseId }));
    if (course === null) throw new Response("Course introuvable", { status: 404 });
    const lu = lireFormulaireArrivee(f, course.partants);
    if (!lu.ok) return { intent, erreurs: lu.erreurs };
    const { lignes, motif } = lu.valeurs;
    const r = await ecrire(args, (c) =>
      intent === "arrivee"
        ? c.mutation(api.courses.enregistrerArrivee, { courseId, lignes })
        : c.mutation(api.courses.corrigerResultat, { courseId, lignes, motif }),
    );
    return r.ok ? redirect(`${page}?fait=${intent}#arrivee`) : { intent, erreurs: r.erreurs };
  }
  if (intent === "officialiser") {
    const r = await ecrire(args, (c) => c.mutation(api.courses.officialiser, { courseId }));
    return r.ok ? redirect(`${page}?fait=officielle#arrivee`) : { intent, erreurs: r.erreurs };
  }
  return { intent: null, erreurs: ["Action inconnue."] };
}

const FORMAT_JOUR = new Intl.DateTimeFormat("fr-FR", { dateStyle: "full", timeZone: "UTC" });
const FORMAT_INSTANT = new Intl.DateTimeFormat("fr-FR", { dateStyle: "short", timeStyle: "short", timeZone: "Africa/Tunis" });

export default function SaisieCourse() {
  const { course, choix, courue, peutCorriger, confirmation } = useLoaderData<typeof loader>();
  const reponse = useActionData<typeof action>();
  const navigation = useNavigation();
  const envoi = navigation.state === "submitting" ? navigation.formData?.get("intent") : null;
  const erreursDe = (...intents: string[]) =>
    reponse?.intent != null && intents.includes(reponse.intent) ? reponse.erreurs : undefined;

  const { statut } = course;
  const programmee = statut === "programmee";
  const annulee = statut === "annulee";
  const officielle = statut === "officielle";
  const engages = course.partants.filter((p) => p.statut !== "non_partant").length;

  return (
    <div className="mx-auto max-w-5xl px-4 py-8">
      <FilAriane courant={`C${course.numero} · ${course.nom}`} />
      <h1 className="text-2xl font-bold text-gray-900 sm:text-3xl">
        C{course.numero} · {course.nom}
      </h1>
      <p className="mt-1 text-gray-700">
        {course.date ? FORMAT_JOUR.format(new Date(`${course.date}T00:00:00Z`)) : "Date inconnue"}
        {course.heureDepart ? ` à ${course.heureDepart.replace(":", " h ")}` : ""} · {course.hippodrome ?? "Hippodrome inconnu"} ·{" "}
        <span className="font-medium">{LIBELLES_STATUT[statut]}</span>
      </p>
      <div className="mt-4">
        <Confirmation message={confirmation} />
        <ListeErreurs erreurs={reponse?.intent == null ? reponse?.erreurs : erreursDe("annuler", "retablir")} />
      </div>

      <section id="fiche" className="mt-6 rounded-xl border border-gray-200 bg-gray-50 p-4" aria-labelledby="titre-fiche">
        <h2 id="titre-fiche" className="mb-3 text-lg font-semibold text-gray-900">
          Fiche de la course
        </h2>
        {programmee ? null : (
          <p className="mb-3 text-sm text-gray-600">
            {annulee ? "Course annulée : rétablissez-la pour la modifier." : "Arrivée saisie : la fiche ne change plus."}
          </p>
        )}
        <ListeErreurs erreurs={erreursDe("fiche")} />
        <fieldset disabled={!programmee}>
          <FormulaireCourse hippodromes={choix.hippodromes} course={course} intent="fiche" enCours={envoi === "fiche"} />
        </fieldset>
        {programmee || annulee ? (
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
          {programmee
            ? "Enregistrer remplace la liste : un cheval retiré est désinscrit."
            : annulee
              ? "Course annulée : rétablissez-la pour modifier ses partants."
              : "Arrivée saisie : les partants ne changent plus."}
        </p>
        <ListeErreurs erreurs={erreursDe("partants")} />
        {choix.chevaux.length === 0 ? (
          <p className="text-sm text-amber-900">
            Aucun cheval actif en base :{" "}
            <Link to="/admin/referentiels/chevaux/nouveau" className="font-medium underline">
              enregistrer un cheval
            </Link>
            .
          </p>
        ) : (
          <SaisiePartants partants={course.partants} choix={choix} modifiable={programmee} enCours={envoi === "partants"} />
        )}
      </section>

      <section id="arrivee" className="mt-6 rounded-xl border border-gray-200 bg-gray-50 p-4" aria-labelledby="titre-arrivee">
        <h2 id="titre-arrivee" className="mb-3 text-lg font-semibold text-gray-900">
          Arrivée
        </h2>
        <ListeErreurs erreurs={erreursDe("arrivee", "correction", "officialiser")} />
        {annulee ? (
          <p className="text-sm text-gray-700">Course annulée : pas d'arrivée.</p>
        ) : programmee && !courue ? (
          <p className="text-sm text-gray-700">L'arrivée se saisit une fois la course courue.</p>
        ) : engages === 0 ? (
          <p className="text-sm text-gray-700">Inscrivez d'abord les partants.</p>
        ) : officielle && !peutCorriger ? (
          <p className="text-sm text-gray-700">Résultat officiel : seul un administrateur peut le corriger.</p>
        ) : (
          <SaisieArrivee
            partants={course.partants}
            correction={officielle}
            enCours={envoi === "arrivee" || envoi === "correction"}
          />
        )}

        {statut === "declaree" ? (
          <Form method="post" className="mt-4 border-t border-gray-200 pt-4">
            <input type="hidden" name="intent" value="officialiser" />
            <p className="mb-2 text-sm text-gray-700">
              Une fois l'arrivée vérifiée, officialisez le résultat : il ne pourra plus être modifié que par une correction
              d'administrateur, avec motif.
            </p>
            <button type="submit" className={boutonPrincipal} disabled={envoi != null}>
              {envoi === "officialiser" ? "Officialisation…" : "Officialiser le résultat"}
            </button>
          </Form>
        ) : null}

        {course.historique.length > 0 ? (
          <div className="mt-6">
            <h3 className="text-base font-semibold text-gray-900">Historique du résultat</h3>
            <ul className="mt-2 space-y-1 text-sm text-gray-700">
              {course.historique.map((h) => (
                <li key={`${h.le}-${h.type}`}>
                  {FORMAT_INSTANT.format(new Date(h.le))} · {h.auteur ?? "?"} · {LIBELLES_DECISION[h.type]}
                  {h.motif ? ` : ${h.motif}` : ""}
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </section>
    </div>
  );
}
