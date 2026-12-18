import { type LoaderFunctionArgs, redirect } from "react-router";

// Adresse historique : la recherche de courses vit sous /races/search.
export function loader({ request }: LoaderFunctionArgs) {
  return redirect(`/races/search${new URL(request.url).search}`, 301);
}
