import { api } from "@fafa/convex/convex/_generated/api";
import  { type Id } from "@fafa/convex/convex/_generated/dataModel";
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
import { ecrire, lire } from "~/server/convex/appel.server";
import { detailRole, LIBELLES_ACTION, LIBELLES_ROLE } from "~/shared/admin/comptes";
import { requireAuth } from "~/utils/auth.server";

export const meta: MetaFunction<typeof loader> = ({ data: d }) => [
  { title: `${d?.compte.nomAffiche ?? "Compte"} | Tunisia Jockey Club` },
];

/** Identifiant Convex d'un profil, tel qu'il apparaît dans l'adresse. */
const idProfil = (id: string | undefined) => (id ?? "") as Id<"profils">;

export async function loader({ request, context, params }: LoaderFunctionArgs) {
  await requireAuth({ request, context }, ["admin"]);
  const { compte, historique } = await lire({ request, context }, async (c) => {
    const compte = await c.query(api.comptes.fiche, { profilId: params.id ?? "" });
    return { compte, historique: compte ? await c.query(api.comptes.journal, { profilId: compte.profilId }) : [] };
  });
  if (compte === null) throw new Response("Compte introuvable", { status: 404 });
  return { compte, historique };
}

const SANS_CACHE = { headers: { "Cache-Control": "no-store" } };

export async function action({ request, context, params }: ActionFunctionArgs) {
  await requireAuth({ request, context }, ["admin"]);
  const profilId = idProfil(params.id);
  const f = await request.formData();
  if (f.get("intent") === "reinitialiser") {
    const r = await ecrire({ request, context }, (c) => c.action(api.comptes.reinitialiserMotDePasse, { profilId }));
    return data(
      r.ok
        ? { intent: "reinitialiser", erreurs: null, motDePasse: r.donnees.motDePasseProvisoire }
        : { intent: "reinitialiser", erreurs: r.erreurs, motDePasse: null },
      SANS_CACHE,
    );
  }
  const r = await ecrire({ request, context }, (c) =>
    c.mutation(api.comptes.modifier, { profilId, ...lireFormulaireModification(f) }),
  );
  return data({ intent: "fiche", erreurs: r.ok ? null : r.erreurs, motDePasse: null }, SANS_CACHE);
}

const FORMAT_DATE = new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Tunis" });

export default function FicheCompteAdmin() {
  const { compte, historique } = useLoaderData<typeof loader>();
  const estMoi = compte.estMoi;
  const reponse = useActionData<typeof action>();
  const navigation = useNavigation();
  const intentEnCours = navigation.state === "submitting" ? navigation.formData?.get("intent") : null;
  return (
    <div className="mx-auto max-w-3xl px-4 py-8">
      <FilArianeAdmin etapes={[{ libelle: "Comptes", lien: "/admin/comptes" }, { libelle: compte.nomAffiche }]} />
      <h1 className="text-2xl font-bold text-gray-900 sm:text-3xl">{compte.nomAffiche}</h1>
      <p className="mb-6 break-all text-sm text-gray-600">
        {compte.identifiant} · {LIBELLES_ROLE[compte.role]}
        {compte.actif ? "" : " · inactif"}
        {compte.motDePasseProvisoire ? " · mot de passe provisoire" : ""}
      </p>

      {reponse?.intent === "reinitialiser" && reponse.motDePasse ? (
        <MotDePasseProvisoire identifiant={compte.identifiant ?? ""} motDePasse={reponse.motDePasse} />
      ) : null}

      <section className="mb-6">
        <h2 className="mb-2 text-lg font-semibold text-gray-900">Fiche</h2>
        {reponse?.intent === "fiche" && !reponse.erreurs ? <Confirmation message="Modifications enregistrées." /> : null}
        <ListeErreurs erreurs={reponse?.intent === "fiche" ? (reponse.erreurs ?? undefined) : undefined} />
        <Form method="post" className="space-y-4 rounded-xl border border-gray-200 bg-white p-4 sm:p-6">
          <input type="hidden" name="intent" value="fiche" />
          <div>
            <label htmlFor="nomAffiche" className={libelle}>
              Nom affiché
            </label>
            <input id="nomAffiche" name="nomAffiche" required maxLength={120} defaultValue={compte.nomAffiche} className={champ} />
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
        {historique.length === 0 ? (
          <p className="text-sm text-gray-600">Aucune action enregistrée.</p>
        ) : (
          <ul className="divide-y divide-gray-200 rounded-xl border border-gray-200 bg-white text-sm">
            {historique.map((e) => (
              <li key={`${e.le}-${e.evenement}`} className="p-3">
                <span className="font-medium text-gray-900">
                  {LIBELLES_ACTION[e.evenement] ?? e.evenement}
                  {e.evenement === "role" ? detailRole(e.detail) : ""}
                </span>
                <span className="block text-gray-600">
                  {FORMAT_DATE.format(new Date(e.le))}
                  {e.auteur ? ` · par ${e.auteur}` : ""}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
