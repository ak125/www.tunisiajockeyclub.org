import { type LoaderFunctionArgs, redirect } from "react-router";

// Adresse historique : la fiche d'une course vit sous /races/:id.
export function loader({ params }: LoaderFunctionArgs) {
  return redirect(`/races/${encodeURIComponent(params.id ?? "")}`, 301);
}
