import {
  type ActionFunctionArgs,
  data,
  Form,
  type LoaderFunctionArgs,
  type MetaFunction,
  useActionData,
  useLoaderData,
  useNavigation,
} from "react-router";
import { ChoixRole } from "~/components/admin/ChoixRole";
import { MotDePasseProvisoire } from "~/components/admin/MotDePasseProvisoire";
import {
  boutonPrincipal,
  boutonSecondaire,
  champ,
  Confirmation,
  FilArianeAdmin,
  libelle,
  ListeErreurs,
} from "~/components/admin/saisie";
import { lireFormulaireModification } from "~/server/admin/comptes.server";
import { ecrireApiPrivee, lireApiPrivee } from "~/server/espace/api.server";
import { type FicheCompte, LIBELLES_ACTION, LIBELLES_ROLE, nomCompte, type RoleCompte } from "~/shared/admin/comptes";
import { requireAuth } from "~/utils/auth.server";

export const meta: MetaFunction<typeof loader> = ({ data: d }) => [
  { title: `${d ? nomCompte(d.compte) : "Compte"} | Tunisia Jockey Club` },
];

export async function loader({ request, params }: LoaderFunctionArgs) {
  const moi = await requireAuth(request, ["admin"]);
  const id = params.id ?? "";
  const compte = await lireApiPrivee<FicheCompte>(request, `/api/admin/comptes/${encodeURIComponent(id)}`);
  return { compte, estMoi: compte.id === moi.id };
}

const SANS_CACHE = { headers: { "Cache-Control": "no-store" } };

export async function action({ request, params }: ActionFunctionArgs) {
  await requireAuth(request, ["admin"]);
  const chemin = `/api/admin/comptes/${encodeURIComponent(params.id ?? "")}`;
  const f = await request.formData();
  if (f.get("intent") === "reinitialiser") {
    const r = await ecrireApiPrivee<{ motDePasseProvisoire: string }>(request, "POST", `${chemin}/reinitialisation`, {});
    return data(
      r.ok
        ? { intent: "reinitialiser", erreurs: null, motDePasse: r.donnees.motDePasseProvisoire }
        : { intent: "reinitialiser", erreurs: r.erreurs, motDePasse: null },
      SANS_CACHE,
    );
  }
  const r = await ecrireApiPrivee(request, "PATCH", chemin, lireFormulaireModification(f));
  return data({ intent: "fiche", erreurs: r.ok ? null : r.erreurs, motDePasse: null }, SANS_CACHE);
}

const FORMAT_DATE = new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Tunis" });

function detailRole(details: unknown) {
  const d = details as { avant?: RoleCompte; apres?: RoleCompte } | null;
  return d?.avant && d.apres ? ` : ${LIBELLES_ROLE[d.avant]} → ${LIBELLES_ROLE[d.apres]}` : "";
}

export default function FicheCompteAdmin() {
  const { compte, estMoi } = useLoaderData<typeof loader>();
  const reponse = useActionData<typeof action>();
  const navigation = useNavigation();
  const intentEnCours = navigation.state === "submitting" ? navigation.formData?.get("intent") : null;
  return (
    <div className="mx-auto max-w-3xl px-4 py-8">
      <FilArianeAdmin etapes={[{ libelle: "Comptes", lien: "/admin/comptes" }, { libelle: nomCompte(compte) }]} />
      <h1 className="text-2xl font-bold text-gray-900 sm:text-3xl">{nomCompte(compte)}</h1>
      <p className="mb-6 break-all text-sm text-gray-600">
        {compte.email} · {LIBELLES_ROLE[compte.role]}
        {compte.actif ? "" : " · inactif"}
        {compte.motDePasseProvisoire ? " · mot de passe provisoire" : ""}
      </p>

      {reponse?.intent === "reinitialiser" && reponse.motDePasse ? (
        <MotDePasseProvisoire email={compte.email} motDePasse={reponse.motDePasse} />
      ) : null}

      <section className="mb-6">
        <h2 className="mb-2 text-lg font-semibold text-gray-900">Fiche</h2>
        {reponse?.intent === "fiche" && !reponse.erreurs ? <Confirmation message="Modifications enregistrées." /> : null}
        <ListeErreurs erreurs={reponse?.intent === "fiche" ? (reponse.erreurs ?? undefined) : undefined} />
        <Form method="post" className="space-y-4 rounded-xl border border-gray-200 bg-white p-4 sm:p-6">
          <input type="hidden" name="intent" value="fiche" />
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="prenom" className={libelle}>
                Prénom
              </label>
              <input id="prenom" name="prenom" maxLength={60} defaultValue={compte.prenom ?? ""} className={champ} />
            </div>
            <div>
              <label htmlFor="nom" className={libelle}>
                Nom
              </label>
              <input id="nom" name="nom" maxLength={60} defaultValue={compte.nom ?? ""} className={champ} />
            </div>
          </div>
          {estMoi ? (
            <p className="text-sm text-gray-600">
              C'est votre compte : vous ne pouvez ni changer votre rôle ni le désactiver. Un autre administrateur le peut.
            </p>
          ) : (
            <>
              <ChoixRole defaut={compte.role} />
              <input type="hidden" name="actifAffiche" value="1" />
              <label htmlFor="actif" className="flex items-center gap-2 text-sm text-gray-800">
                <input id="actif" name="actif" type="checkbox" defaultChecked={compte.actif} className="h-4 w-4 rounded border-gray-300" />
                Actif (peut se connecter). Désactivé, ses sessions sont fermées aussitôt.
              </label>
            </>
          )}
          <button type="submit" className={boutonPrincipal} disabled={intentEnCours === "fiche"}>
            {intentEnCours === "fiche" ? "Enregistrement…" : "Enregistrer"}
          </button>
        </Form>
      </section>

      {estMoi ? null : (
        <section className="mb-6 rounded-xl border border-gray-200 bg-white p-4 sm:p-6">
          <h2 className="mb-2 text-lg font-semibold text-gray-900">Mot de passe</h2>
          <p className="mb-3 text-sm text-gray-600">
            Crée un nouveau mot de passe provisoire, affiché une seule fois. L'ancien ne marche plus et les sessions
            ouvertes du compte sont fermées.
          </p>
          <ListeErreurs erreurs={reponse?.intent === "reinitialiser" ? (reponse.erreurs ?? undefined) : undefined} />
          <Form method="post">
            <input type="hidden" name="intent" value="reinitialiser" />
            <button type="submit" className={boutonSecondaire} disabled={intentEnCours === "reinitialiser"}>
              {intentEnCours === "reinitialiser" ? "Réinitialisation…" : "Réinitialiser le mot de passe"}
            </button>
          </Form>
        </section>
      )}

      <section>
        <h2 className="mb-2 text-lg font-semibold text-gray-900">Historique</h2>
        {compte.historique.length === 0 ? (
          <p className="text-sm text-gray-600">Aucune action enregistrée (compte antérieur à l'historique).</p>
        ) : (
          <ul className="divide-y divide-gray-200 rounded-xl border border-gray-200 bg-white text-sm">
            {compte.historique.map((e) => (
              <li key={`${e.le}-${e.action}`} className="p-3">
                <span className="font-medium text-gray-900">
                  {LIBELLES_ACTION[e.action] ?? e.action}
                  {e.action === "role" ? detailRole(e.details) : ""}
                </span>
                <span className="block text-gray-600">
                  {FORMAT_DATE.format(new Date(e.le))}
                  {e.par ? ` · par ${e.par}` : ""}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
