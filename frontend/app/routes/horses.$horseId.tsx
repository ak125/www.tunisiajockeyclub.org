import { type LoaderFunctionArgs, redirect } from "react-router";

// Adresse historique : la fiche publique d'un cheval vit sous /horse/:id.
export function loader({ params }: LoaderFunctionArgs) {
  return redirect(`/horse/${encodeURIComponent(params.horseId ?? "")}`, 301);
}
