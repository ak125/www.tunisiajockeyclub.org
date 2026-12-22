import { api } from "@fafa/convex/convex/_generated/api";
import {
  type ActionFunctionArgs,
  Form,
  type LoaderFunctionArgs,
  type MetaFunction,
  redirect,
  useActionData,
  useLoaderData,
  useNavigation,
} from "react-router";
import { boutonPrincipal, champ, FilArianeAdmin, libelle, ListeErreurs } from "~/components/admin/saisie";
import { clientConvex, codeErreur, requireAuth } from "~/utils/auth.server";

export const meta: MetaFunction = () => [{ title: "Changer mon mot de passe | Tunisia Jockey Club" }];

export async function loader({ request, context }: LoaderFunctionArgs) {
  const user = await requireAuth({ request, context });
  return { provisoire: user.doitChangerMotDePasse };
}

const texte = (f: FormData, cle: string) => {
  const v = f.get(cle);
  return typeof v === "string" ? v : "";
};

const MESSAGES: Record<string, string> = {
  TROP_COURT: "Le nouveau mot de passe doit faire 12 caractères au moins.",
  TROP_LONG: "Le nouveau mot de passe doit faire 100 caractères au plus.",
  ESPACES_AUTOUR: "Le nouveau mot de passe ne doit pas commencer ni finir par une espace.",
  IDENTIQUE: "Le nouveau mot de passe doit être différent de l'actuel.",
  MOT_DE_PASSE_ACTUEL_INCORRECT: "Le mot de passe actuel est incorrect.",
  TROP_DE_TENTATIVES: "Trop de tentatives. Réessayez dans quelques minutes.",
};

export async function action({ request, context }: ActionFunctionArgs) {
  await requireAuth({ request, context });
  const f = await request.formData();
  const nouveau = texte(f, "nouveau");
  if (nouveau !== texte(f, "confirmation")) {
    return { erreurs: ["La confirmation ne correspond pas au nouveau mot de passe."] };
  }
  try {
    const client = await clientConvex({ context });
    const r = await client.mutation(api.comptes.changerMotDePasse, { actuel: texte(f, "actuel"), nouveau });
    if (!r.ok) return { erreurs: [MESSAGES[r.erreur] ?? "Mot de passe refusé."] };
  } catch (e) {
    console.error("Changement de mot de passe impossible :", codeErreur(e) ?? e);
    return { erreurs: ["Service momentanément indisponible. Réessayez plus tard."] };
  }
  // La session courante reste ouverte ; les autres sont fermées par Convex.
  return redirect("/dashboard?fait=mot-de-passe");
}

export default function MotDePasse() {
  const { provisoire } = useLoaderData<typeof loader>();
  const reponse = useActionData<typeof action>();
  const enCours = useNavigation().state === "submitting";
  return (
    <div className="mx-auto max-w-md px-4 py-8">
      {provisoire ? null : <FilArianeAdmin etapes={[{ libelle: "Changer mon mot de passe" }]} />}
      <h1 className="mb-2 text-2xl font-bold text-gray-900">Changer mon mot de passe</h1>
      {provisoire ? (
        <p role="status" className="mb-4 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
          Votre mot de passe est provisoire : choisissez-en un avant de continuer.
        </p>
      ) : (
        <p className="mb-4 text-sm text-gray-600">Vos autres sessions ouvertes seront fermées.</p>
      )}
      <ListeErreurs erreurs={reponse?.erreurs} />
      <Form method="post" className="space-y-4 rounded-xl border border-gray-200 bg-white p-4 sm:p-6">
        <div>
          <label htmlFor="actuel" className={libelle}>
            {provisoire ? "Mot de passe provisoire" : "Mot de passe actuel"}
          </label>
          <input id="actuel" name="actuel" type="password" autoComplete="current-password" required className={champ} />
        </div>
        <div>
          <label htmlFor="nouveau" className={libelle}>
            Nouveau mot de passe
          </label>
          <input
            id="nouveau"
            name="nouveau"
            type="password"
            autoComplete="new-password"
            minLength={12}
            maxLength={100}
            required
            aria-describedby="nouveau-aide"
            className={champ}
          />
          <p id="nouveau-aide" className="mt-1 text-xs text-gray-600">
            12 caractères au moins. Une phrase de plusieurs mots est plus sûre et plus facile à retenir.
          </p>
        </div>
        <div>
          <label htmlFor="confirmation" className={libelle}>
            Confirmation
          </label>
          <input
            id="confirmation"
            name="confirmation"
            type="password"
            autoComplete="new-password"
            minLength={12}
            maxLength={100}
            required
            className={champ}
          />
        </div>
        <button type="submit" className={boutonPrincipal} disabled={enCours}>
          {enCours ? "Enregistrement…" : "Changer le mot de passe"}
        </button>
      </Form>
    </div>
  );
}
