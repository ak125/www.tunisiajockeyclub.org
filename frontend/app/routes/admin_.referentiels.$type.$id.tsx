import {
  type ActionFunctionArgs,
  type LoaderFunctionArgs,
  type MetaFunction,
  redirect,
  useActionData,
  useLoaderData,
  useNavigation,
  useSearchParams,
} from "react-router";
import { FormulaireReferentiel } from "~/components/admin/FormulaireReferentiel";
import { Confirmation, FilArianeAdmin, ListeErreurs } from "~/components/admin/saisie";
import { lireFormulaireReferentiel } from "~/server/admin/referentiels.server";
import { ecrireApiPrivee, lireApiPrivee } from "~/server/espace/api.server";
import { CHAMPS, estType, type Fiche, LIBELLES, type LigneReferentiel } from "~/shared/admin/referentiels";
import { requireAuth } from "~/utils/auth.server";

const NOUVEAU = "nouveau";

export const meta: MetaFunction<typeof loader> = ({ data }) => [
  { title: `${data ? (data.fiche ? LIBELLES[data.type].singulier : LIBELLES[data.type].nouveau) : "Fiche"} | Tunisia Jockey Club` },
];

function lireType(type: string | undefined) {
  if (!estType(type)) throw new Response("Type de fiche inconnu", { status: 404 });
  return type;
}

export async function loader({ request, params }: LoaderFunctionArgs) {
  await requireAuth(request, ["operator", "admin"]);
  const type = lireType(params.type);
  const id = params.id ?? NOUVEAU;
  const [fiche, proprietaires, entraineurs] = await Promise.all([
    id === NOUVEAU ? null : lireApiPrivee<Fiche>(request, `/api/admin/referentiels/${type}/${encodeURIComponent(id)}`),
    type === "chevaux" ? lireApiPrivee<LigneReferentiel[]>(request, "/api/admin/referentiels/proprietaires") : [],
    type === "chevaux" ? lireApiPrivee<LigneReferentiel[]>(request, "/api/admin/referentiels/entraineurs") : [],
  ]);
  return { type, fiche, references: { proprietaires, entraineurs } };
}

export async function action({ request, params }: ActionFunctionArgs) {
  await requireAuth(request, ["operator", "admin"]);
  const type = lireType(params.type);
  const id = params.id ?? NOUVEAU;
  const corps = lireFormulaireReferentiel(type, await request.formData());
  const resultat =
    id === NOUVEAU
      ? await ecrireApiPrivee<{ id: string }>(request, "POST", `/api/admin/referentiels/${type}`, corps)
      : await ecrireApiPrivee<{ id: string }>(request, "PATCH", `/api/admin/referentiels/${type}/${encodeURIComponent(id)}`, corps);
  if (!resultat.ok) return { erreurs: resultat.erreurs };
  return redirect(`/admin/referentiels/${type}/${resultat.donnees.id}?fait=${id === NOUVEAU ? "creee" : "modifiee"}`);
}

const MESSAGES: Record<string, string> = {
  creee: "Fiche créée.",
  modifiee: "Modifications enregistrées.",
};

export default function FicheReferentiel() {
  const { type, fiche, references } = useLoaderData<typeof loader>();
  const reponse = useActionData<typeof action>();
  const navigation = useNavigation();
  const [recherche] = useSearchParams();
  const l = LIBELLES[type];
  const titre = fiche ? `${l.singulier} : ${String(fiche.nom ?? fiche.ecurie ?? fiche.licence ?? "")}` : l.nouveau;
  return (
    <div className="mx-auto max-w-3xl px-4 py-8">
      <FilArianeAdmin
        etapes={[
          { libelle: "Chevaux, personnes et hippodromes", lien: "/admin/referentiels" },
          { libelle: l.pluriel, lien: `/admin/referentiels/${type}` },
          { libelle: fiche ? l.singulier : l.nouveau },
        ]}
      />
      <h1 className="mb-6 text-2xl font-bold text-gray-900 sm:text-3xl">{titre}</h1>
      {reponse?.erreurs ? null : <Confirmation message={MESSAGES[recherche.get("fait") ?? ""]} />}
      <ListeErreurs erreurs={reponse?.erreurs} />
      <FormulaireReferentiel
        key={String(fiche?.id ?? NOUVEAU)}
        champs={CHAMPS[type]}
        fiche={fiche ?? undefined}
        references={references}
        enCours={navigation.state === "submitting"}
      />
    </div>
  );
}
