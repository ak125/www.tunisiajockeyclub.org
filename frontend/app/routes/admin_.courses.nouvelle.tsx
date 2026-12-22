import { api } from "@fafa/convex/convex/_generated/api";
import {
  type ActionFunctionArgs,
  type LoaderFunctionArgs,
  Link,
  type MetaFunction,
  redirect,
  useActionData,
  useLoaderData,
  useNavigation,
} from "react-router";
import { FormulaireCourse } from "~/components/admin/FormulaireCourse";
import { FilAriane, ListeErreurs } from "~/components/admin/saisie";
import { lireFormulaireCourse } from "~/server/admin/saisie-courses.server";
import { ecrire, lire } from "~/server/convex/appel.server";
import { requireAuth } from "~/utils/auth.server";

export const meta: MetaFunction = () => [{ title: "Nouvelle course | Tunisia Jockey Club" }];

export async function loader({ request, context }: LoaderFunctionArgs) {
  await requireAuth({ request, context }, ["operator", "admin"]);
  const { hippodromes } = await lire({ request, context }, (c) => c.query(api.saisie.choix, {}));
  return { hippodromes };
}

export async function action({ request, context }: ActionFunctionArgs) {
  await requireAuth({ request, context }, ["operator", "admin"]);
  const lu = lireFormulaireCourse(await request.formData());
  if (!lu.ok) return { erreurs: lu.erreurs };
  const r = await ecrire({ request, context }, (c) => c.mutation(api.saisie.creerCourse, lu.valeurs));
  if (!r.ok) return { erreurs: r.erreurs };
  return redirect(`/admin/courses/${r.donnees}?fait=creee`);
}

export default function NouvelleCourse() {
  const { hippodromes } = useLoaderData<typeof loader>();
  const reponse = useActionData<typeof action>();
  const navigation = useNavigation();
  return (
    <div className="mx-auto max-w-3xl px-4 py-8">
      <FilAriane courant="Nouvelle course" />
      <h1 className="mb-6 text-2xl font-bold text-gray-900 sm:text-3xl">Nouvelle course</h1>
      <ListeErreurs erreurs={reponse?.erreurs} />
      {hippodromes.length === 0 ? (
        <p className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-amber-900">
          Aucun hippodrome en base : il faut d'abord en{" "}
          <Link to="/admin/referentiels/hippodromes/nouveau" className="font-medium underline">
            enregistrer un
          </Link>
          .
        </p>
      ) : (
        <FormulaireCourse hippodromes={hippodromes} enCours={navigation.state === "submitting"} />
      )}
    </div>
  );
}
