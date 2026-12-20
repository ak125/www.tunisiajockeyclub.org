import { data, type LoaderFunctionArgs, type MetaFunction, useLoaderData } from "react-router";
import { Indisponible, Introuvable } from "~/components/etat/EtatsLecture";
import { TrainerProfile } from "~/components/profiles/TrainerProfile";
import { lireProfilPourPage } from "~/server/profils/profils.server";
import { metaPage } from "~/shared/referencement/meta";

export async function loader({ params, request }: LoaderFunctionArgs) {
  const issue = await lireProfilPourPage("entraineurs", params.id, undefined, request.signal);
  switch (issue.etat) {
    case "ok":
      return { etat: "ok" as const, fiche: issue.valeur };
    case "introuvable":
      return data({ etat: "introuvable" as const }, { status: 404 });
    case "indisponible":
      return data({ etat: "indisponible" as const }, { status: 503, headers: { "Retry-After": "30" } });
  }
}

export const meta: MetaFunction<typeof loader> = ({ data: page }) => {
  if (page?.etat !== "ok") return metaPage(null, "");
  const { fiche } = page;
  return metaPage(fiche.full_name, `Fiche de l'entraîneur ${fiche.full_name} : chevaux entraînés et résultats.`);
};

const RETOUR = { vers: "/courses", libelle: "Retour aux courses" };

export default function TrainerDetailPage() {
  const page = useLoaderData<typeof loader>();

  if (page.etat === "indisponible") {
    return (
      <Indisponible
        titre="Fiche de l'entraîneur momentanément indisponible"
        texte="Ces informations ne peuvent pas être chargées pour le moment. Rien n'est affiché plutôt que des données incertaines."
        retour={RETOUR}
      />
    );
  }
  if (page.etat === "introuvable") {
    return <Introuvable titre="Entraîneur introuvable" retour={RETOUR} />;
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-green-50 to-blue-50 py-8">
      <div className="container mx-auto px-4">
        <TrainerProfile trainer={page.fiche} />
      </div>
    </div>
  );
}
