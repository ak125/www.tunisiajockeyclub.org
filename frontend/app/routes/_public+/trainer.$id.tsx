import  { type ComponentProps } from "react";
import { type LoaderFunctionArgs, type MetaFunction, useLoaderData } from "react-router";
import { TrainerProfile } from "~/components/profiles/TrainerProfile";
import { lireProfil } from "~/server/profils/profils.server";
import { metaPage } from "~/shared/referencement/meta";

export async function loader({ params }: LoaderFunctionArgs) {
  const trainer = await lireProfil<ComponentProps<typeof TrainerProfile>["trainer"]>("entraineurs", params.id);
  return { trainer };
}

export const meta: MetaFunction<typeof loader> = ({ data }) =>
  metaPage(data?.trainer.full_name, data ? `Fiche de l'entraîneur ${data.trainer.full_name} : chevaux entraînés et résultats.` : "");

export default function TrainerDetailPage() {
  const { trainer } = useLoaderData<typeof loader>();

  return (
    <div className="min-h-screen bg-gradient-to-br from-green-50 to-blue-50 py-8">
      <div className="container mx-auto px-4">
        <TrainerProfile trainer={trainer} />
      </div>
    </div>
  );
}
