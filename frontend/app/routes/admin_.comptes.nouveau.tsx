import {
  type ActionFunctionArgs,
  data,
  Form,
  Link,
  type LoaderFunctionArgs,
  type MetaFunction,
  useActionData,
  useNavigation,
} from "react-router";
import { ChoixRole } from "~/components/admin/ChoixRole";
import { MotDePasseProvisoire } from "~/components/admin/MotDePasseProvisoire";
import { boutonPrincipal, boutonSecondaire, champ, FilArianeAdmin, libelle, ListeErreurs } from "~/components/admin/saisie";
import { lireFormulaireCreation } from "~/server/admin/comptes.server";
import { ecrireApiPrivee } from "~/server/espace/api.server";
import { requireAuth } from "~/utils/auth.server";

export const meta: MetaFunction = () => [{ title: "Nouveau compte | Tunisia Jockey Club" }];

export async function loader({ request }: LoaderFunctionArgs) {
  await requireAuth(request, ["admin"]);
  return null;
}

// Réponse contenant un mot de passe : jamais mise en cache.
const SANS_CACHE = { headers: { "Cache-Control": "no-store" } };

export async function action({ request }: ActionFunctionArgs) {
  await requireAuth(request, ["admin"]);
  const corps = lireFormulaireCreation(await request.formData());
  const r = await ecrireApiPrivee<{ id: string; motDePasseProvisoire: string }>(request, "POST", "/api/admin/comptes", corps);
  if (!r.ok) return data({ erreurs: r.erreurs, cree: null }, SANS_CACHE);
  return data({ erreurs: null, cree: { id: r.donnees.id, email: corps.email.toLowerCase(), motDePasse: r.donnees.motDePasseProvisoire } }, SANS_CACHE);
}

export default function NouveauCompte() {
  const reponse = useActionData<typeof action>();
  const enCours = useNavigation().state === "submitting";
  return (
    <div className="mx-auto max-w-xl px-4 py-8">
      <FilArianeAdmin etapes={[{ libelle: "Comptes", lien: "/admin/comptes" }, { libelle: "Nouveau compte" }]} />
      <h1 className="mb-6 text-2xl font-bold text-gray-900 sm:text-3xl">Nouveau compte</h1>
      {reponse?.cree ? (
        <>
          <MotDePasseProvisoire email={reponse.cree.email} motDePasse={reponse.cree.motDePasse} />
          <div className="flex flex-wrap gap-2">
            <Link to={`/admin/comptes/${reponse.cree.id}`} className={boutonSecondaire}>
              Voir le compte
            </Link>
            <Link to="/admin/comptes" className={boutonSecondaire}>
              Retour aux comptes
            </Link>
          </div>
        </>
      ) : (
        <>
          <ListeErreurs erreurs={reponse?.erreurs ?? undefined} />
          <Form method="post" className="space-y-4 rounded-xl border border-gray-200 bg-white p-4 sm:p-6">
            <div>
              <label htmlFor="email" className={libelle}>
                Adresse e-mail <span className="text-red-700">*</span>
              </label>
              <input id="email" name="email" type="email" required maxLength={254} autoComplete="off" className={champ} />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="prenom" className={libelle}>
                  Prénom
                </label>
                <input id="prenom" name="prenom" maxLength={60} className={champ} />
              </div>
              <div>
                <label htmlFor="nom" className={libelle}>
                  Nom
                </label>
                <input id="nom" name="nom" maxLength={60} className={champ} />
              </div>
            </div>
            <ChoixRole defaut="member" />
            <p className="text-sm text-gray-600">
              Un mot de passe provisoire sera créé et affiché une seule fois, ici.
            </p>
            <button type="submit" className={boutonPrincipal} disabled={enCours}>
              {enCours ? "Création…" : "Créer le compte"}
            </button>
          </Form>
        </>
      )}
    </div>
  );
}
