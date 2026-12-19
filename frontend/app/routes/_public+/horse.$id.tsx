import  { type ComponentProps } from "react";
import { type LoaderFunctionArgs, type MetaFunction, useLoaderData } from "react-router";
import { HorseProfile } from "~/components/profiles/HorseProfile";
import { lireProfil } from "~/server/profils/profils.server";
import { metaPage } from "~/shared/referencement/meta";

export async function loader({ params }: LoaderFunctionArgs) {
  const horse = await lireProfil<ComponentProps<typeof HorseProfile>["horse"]>("chevaux", params.id);
  return { horse };
}

export const meta: MetaFunction<typeof loader> = ({ data }) =>
  metaPage(data?.horse.name, data ? `Fiche du cheval ${data.horse.name} : origines, entourage et engagements.` : "");

export default function HorseDetailPage() {
  const { horse } = useLoaderData<typeof loader>();

  return (
    <div className="min-h-screen bg-gradient-to-br from-green-50 to-blue-50 py-8">
      <div className="container mx-auto px-4">
        <HorseProfile horse={horse} />
      </div>
    </div>
  );
}
