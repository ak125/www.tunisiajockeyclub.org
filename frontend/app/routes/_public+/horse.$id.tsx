import { data, type LoaderFunctionArgs, type MetaFunction, useLoaderData } from "react-router";
import { Indisponible, Introuvable } from "~/components/etat/EtatsLecture";
import { FicheChevalPublique } from "~/components/profils/Fiches";
import { lireProfilPourPage } from "~/server/profils/profils.server";
import { metaPage } from "~/shared/referencement/meta";

export async function loader({ params, request }: LoaderFunctionArgs) {
  const issue = await lireProfilPourPage("chevaux", params.id, undefined, request.signal);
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
  return metaPage(fiche.nom, `Fiche du cheval ${fiche.nom} : origines, entourage et courses.`);
};

const RETOUR = { vers: "/courses", libelle: "Retour aux courses" };

export default function HorseDetailPage() {
  const page = useLoaderData<typeof loader>();

  if (page.etat === "indisponible") {
    return (
      <Indisponible
        titre="Fiche du cheval momentanément indisponible"
        texte="Ces informations ne peuvent pas être chargées pour le moment. Rien n'est affiché plutôt que des données incertaines."
        retour={RETOUR}
      />
    );
  }
  if (page.etat === "introuvable") {
    return <Introuvable titre="Cheval introuvable" retour={RETOUR} />;
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-green-50 to-blue-50 py-8">
      <div className="container mx-auto px-4">
        <FicheChevalPublique cheval={page.fiche} />
      </div>
    </div>
  );
}
