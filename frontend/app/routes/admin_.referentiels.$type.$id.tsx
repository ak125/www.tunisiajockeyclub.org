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
import { enregistrerFiche, lireFiche, personnesLicenciees } from "~/server/admin/referentiels.server";
import { ecrire, lire } from "~/server/convex/appel.server";
import { sessionDe } from "~/server/convex/session.server";
import { CHAMPS, estType, LIBELLES } from "~/shared/admin/referentiels";
import { requireAuth } from "~/utils/auth.server";

const NOUVEAU = "nouveau";

export const meta: MetaFunction<typeof loader> = ({ data }) => [
  { title: `${data ? (data.fiche ? LIBELLES[data.type].singulier : LIBELLES[data.type].nouveau) : "Fiche"} | Tunisia Jockey Club` },
];

function lireType(type: string | undefined) {
  if (!estType(type)) throw new Response("Type de fiche inconnu", { status: 404 });
  return type;
}

export async function loader({ request, context, params }: LoaderFunctionArgs) {
  await requireAuth({ request, context }, ["operator", "admin"]);
  const type = lireType(params.type);
  const id = params.id ?? NOUVEAU;
  const { fiche, proprietaires, entraineurs } = await lire({ request, context }, async (c) => {
    const [fiche, proprietaires, entraineurs] = await Promise.all([
      id === NOUVEAU ? null : lireFiche(c, type, id),
      type === "chevaux" ? personnesLicenciees(c, "proprietaires") : [],
      type === "chevaux" ? personnesLicenciees(c, "entraineurs") : [],
    ]);
    return { fiche, proprietaires, entraineurs };
  });
  if (id !== NOUVEAU && fiche === null) throw new Response("Fiche introuvable", { status: 404 });
  return { type, fiche, references: { proprietaires, entraineurs } };
}

export async function action({ request, context, params }: ActionFunctionArgs) {
  await requireAuth({ request, context }, ["operator", "admin"]);
  const type = lireType(params.type);
  const id = params.id ?? NOUVEAU;
  const client = await sessionDe(context).client();
  const lu = await enregistrerFiche(client, type, id === NOUVEAU ? null : id, await request.formData());
  if (!lu.ok) return { erreurs: lu.erreurs };
  const r = await ecrire({ request, context }, () => lu.valeurs());
  if (!r.ok) return { erreurs: r.erreurs };
  return redirect(`/admin/referentiels/${type}/${r.donnees}?fait=${id === NOUVEAU ? "creee" : "modifiee"}`);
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
  const titre = fiche ? `${l.singulier} : ${String(fiche.titre ?? "")}` : l.nouveau;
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
      {fiche?.autresLicences ? (
        <p className="mb-4 text-sm text-gray-600">Autres licences de cette personne : {String(fiche.autresLicences)}.</p>
      ) : null}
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
