import  { type ComponentProps } from "react";
import { type LoaderFunctionArgs, type MetaFunction, useLoaderData } from "react-router";
import { JockeyProfile } from "~/components/profiles/JockeyProfile";
import { lireProfil } from "~/server/profils/profils.server";
import { metaPage } from "~/shared/referencement/meta";

export async function loader({ params }: LoaderFunctionArgs) {
  const jockey = await lireProfil<ComponentProps<typeof JockeyProfile>["jockey"]>("jockeys", params.id);
  return { jockey };
}

export const meta: MetaFunction<typeof loader> = ({ data }) =>
  metaPage(data?.jockey.full_name, data ? `Fiche du jockey ${data.jockey.full_name} : courses et résultats.` : "");

export default function JockeyDetailPage() {
  const { jockey } = useLoaderData<typeof loader>();

  return (
    <div className="min-h-screen bg-gradient-to-br from-green-50 to-blue-50 py-8">
      <div className="container mx-auto px-4">
        <JockeyProfile jockey={jockey} />
      </div>
    </div>
  );
}
