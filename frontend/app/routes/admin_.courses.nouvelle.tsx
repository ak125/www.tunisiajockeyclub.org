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
import { ecrireApiPrivee, lireApiPrivee } from "~/server/espace/api.server";
import { type Referentiels } from "~/shared/admin/saisie-courses";
import { requireAuth } from "~/utils/auth.server";

export const meta: MetaFunction = () => [{ title: "Nouvelle course | Tunisia Jockey Club" }];

export async function loader({ request }: LoaderFunctionArgs) {
  await requireAuth(request, ["operator", "admin"]);
  const { hippodromes } = await lireApiPrivee<Referentiels>(request, "/api/admin/courses/referentiels");
  return { hippodromes };
}

export async function action({ request }: ActionFunctionArgs) {
  await requireAuth(request, ["operator", "admin"]);
  const resultat = await ecrireApiPrivee<{ id: string }>(
    request,
    "POST",
    "/api/admin/courses",
    lireFormulaireCourse(await request.formData()),
  );
  if (!resultat.ok) return { erreurs: resultat.erreurs };
  return redirect(`/admin/courses/${resultat.donnees.id}?fait=creee`);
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
