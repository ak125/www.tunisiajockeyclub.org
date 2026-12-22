import { api } from "@fafa/convex/convex/_generated/api";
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
import { ecrire } from "~/server/convex/appel.server";
import { requireAuth } from "~/utils/auth.server";

export const meta: MetaFunction = () => [{ title: "Nouveau compte | Tunisia Jockey Club" }];

export async function loader({ request, context }: LoaderFunctionArgs) {
  await requireAuth({ request, context }, ["admin"]);
  return null;
}

// Réponse contenant un mot de passe : jamais mise en cache.
const SANS_CACHE = { headers: { "Cache-Control": "no-store" } };

export async function action({ request, context }: ActionFunctionArgs) {
  await requireAuth({ request, context }, ["admin"]);
  const { identifiant, nomAffiche, role } = lireFormulaireCreation(await request.formData());
  if (role === null) return data({ erreurs: ["Choisissez un rôle."], cree: null }, SANS_CACHE);
  const r = await ecrire({ request, context }, (c) => c.action(api.comptes.creer, { identifiant, nomAffiche, role }));
  if (!r.ok) return data({ erreurs: r.erreurs, cree: null }, SANS_CACHE);
  return data({ erreurs: null, cree: { id: r.donnees.profilId, identifiant, motDePasse: r.donnees.motDePasseProvisoire } }, SANS_CACHE);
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
          <MotDePasseProvisoire identifiant={reponse.cree.identifiant} motDePasse={reponse.cree.motDePasse} />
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
              <label htmlFor="identifiant" className={libelle}>
                Identifiant de connexion <span className="text-red-700">*</span>
              </label>
              <input
                id="identifiant"
                name="identifiant"
                required
                maxLength={64}
                autoComplete="off"
                autoCapitalize="none"
                spellCheck={false}
                aria-describedby="identifiant-aide"
                className={champ}
              />
              <p id="identifiant-aide" className="mt-1 text-xs text-gray-600">
                Par exemple prenom.nom : lettres minuscules, chiffres, point, tiret ou tiret bas.
              </p>
            </div>
            <div>
              <label htmlFor="nomAffiche" className={libelle}>
                Nom affiché <span className="text-red-700">*</span>
              </label>
              <input id="nomAffiche" name="nomAffiche" required maxLength={120} className={champ} />
            </div>
            <ChoixRole defaut="membre" />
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
