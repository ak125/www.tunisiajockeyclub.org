import { type RemixService } from "@fafa/backend";
import {type LinksFunction, type LoaderFunctionArgs, isRouteErrorResponse, Link, Links, Meta, Outlet, Scripts, ScrollRestoration, useRouteError, useRouteLoaderData } from "react-router";
import { CoqueSite } from "./components/layout/CoqueSite";
import "./global.css";
import "./styles/design-system.css";
import { getOptionalUser } from "./utils/auth.server";

export const links: LinksFunction = () => [
  { rel: "icon", href: "/favicon.ico", sizes: "32x32" },
  { rel: "icon", href: "/favicon-32x32.png", type: "image/png", sizes: "32x32" },
  { rel: "icon", href: "/favicon-16x16.png", type: "image/png", sizes: "16x16" },
  { rel: "apple-touch-icon", href: "/apple-touch-icon.png" },
  { rel: "manifest", href: "/site.webmanifest" },
];

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const user = await getOptionalUser(request);
  return { 
    user
    };
};

export const useOptionalUser = () => {
  const data = useRouteLoaderData<typeof loader>("root");

  if (!data) {
    throw new Error('Root loader was not run');
  }
  return data.user;
}

declare module "react-router" {
  interface AppLoadContext {
    remixService: RemixService; // Changed from 'any' to 'RemixService'
    user: unknown
  }
}

export function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr" className="h-full">
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <meta name="theme-color" content="#0F766E" />
        <Meta />
        <Links />
      </head>
      <body className="h-full bg-gray-50">
        <CoqueSite>{children}</CoqueSite>
        <ScrollRestoration />
        <Scripts />
      </body>
    </html>
  );
}

export default function App() {
  return <Outlet />;
}

/** Erreur de navigation : message en français, dans la coque du site, sans détail technique. */
export function ErrorBoundary() {
  const erreur = useRouteError();
  const statut = isRouteErrorResponse(erreur) ? erreur.status : 500;
  const [titre, texte] =
    statut === 404
      ? ["Page introuvable", "Cette adresse ne correspond à aucune page du site."]
      : statut === 503
        ? ["Service momentanément indisponible", "Réessayez dans quelques instants."]
        : statut === 403
          ? ["Accès refusé", "Votre compte n'a pas accès à cette page."]
          : ["Une erreur est survenue", "La page n'a pas pu être affichée. Réessayez dans quelques instants."];
  return (
    <div className="mx-auto max-w-xl px-4 py-16 text-center">
      <p className="text-sm font-semibold text-gray-500">Erreur {statut}</p>
      <h1 className="mt-2 text-2xl font-bold text-gray-900">{titre}</h1>
      <p className="mt-2 text-gray-600">{texte}</p>
      <Link to="/" className="mt-6 inline-block rounded-lg bg-blue-700 px-4 py-2 font-medium text-white hover:bg-blue-800">
        Retour à l'accueil
      </Link>
    </div>
  );
}
