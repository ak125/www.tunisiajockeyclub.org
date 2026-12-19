import { Menu, X } from "lucide-react";
import { useEffect, useState } from "react";
import { Form, Link, NavLink, useLocation, useRouteLoaderData } from "react-router";

/**
 * Coque commune à toutes les pages : en-tête, menu et pied de page.
 *
 * - Aucun contenu qui dépend de l'heure ou du hasard : le rendu serveur et
 *   le rendu du navigateur sont identiques (plus d'erreur d'hydratation).
 * - Aucun indicateur décoratif (« Système opérationnel », pastilles de
 *   notification, badges « Pro » ou « Elite ») : rien qui ne soit vrai.
 * - Le menu ne mène qu'à des pages qui affichent des données réelles.
 * - Sur écran étroit, le menu est replié derrière un bouton ; il se referme
 *   à chaque changement de page.
 */

interface UtilisateurCoque {
  name: string;
  role: string;
}

const LIENS = [
  { to: "/", libelle: "Accueil", exact: true },
  { to: "/courses", libelle: "Courses", exact: false },
] as const;

function lienClasse({ isActive }: { isActive: boolean }) {
  return `block rounded-md px-3 py-2 text-base font-medium sm:text-sm ${
    isActive ? "bg-blue-50 text-blue-800" : "text-gray-700 hover:bg-gray-100 hover:text-gray-900"
  }`;
}

export function EnTeteSite() {
  const donnees = useRouteLoaderData("root") as { user?: UtilisateurCoque | null } | undefined;
  const user = donnees?.user ?? null;
  const [ouvert, setOuvert] = useState(false);
  const location = useLocation();

  useEffect(() => {
    setOuvert(false);
  }, [location.pathname]);

  const compte = user ? (
    <>
      <NavLink to="/dashboard" className={lienClasse}>
        Mon espace
      </NavLink>
      <Form method="post" action="/logout">
        <button
          type="submit"
          className="block w-full rounded-md px-3 py-2 text-left text-base font-medium text-gray-700 hover:bg-gray-100 sm:text-sm"
        >
          Se déconnecter
        </button>
      </Form>
    </>
  ) : (
    <NavLink to="/login" className={lienClasse}>
      Connexion
    </NavLink>
  );

  return (
    <header className="border-b border-gray-200 bg-white">
      <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3">
        <Link to="/" className="flex items-center gap-2 text-lg font-bold text-gray-900">
          <span aria-hidden="true">🏇</span>
          <span>Tunisia Jockey Club</span>
        </Link>

        <nav aria-label="Navigation principale" className="hidden items-center gap-1 sm:flex">
          {LIENS.map((l) => (
            <NavLink key={l.to} to={l.to} end={l.exact} className={lienClasse}>
              {l.libelle}
            </NavLink>
          ))}
          <span className="mx-2 h-5 w-px bg-gray-200" aria-hidden="true" />
          {compte}
        </nav>

        <button
          type="button"
          className="rounded-md p-2 text-gray-700 hover:bg-gray-100 sm:hidden"
          aria-expanded={ouvert}
          aria-controls="menu-mobile"
          onClick={() => setOuvert((o) => !o)}
        >
          {ouvert ? <X className="h-6 w-6" aria-hidden="true" /> : <Menu className="h-6 w-6" aria-hidden="true" />}
          <span className="sr-only">{ouvert ? "Fermer le menu" : "Ouvrir le menu"}</span>
        </button>
      </div>

      {ouvert ? (
        <nav id="menu-mobile" aria-label="Navigation principale" className="border-t border-gray-200 px-4 py-2 sm:hidden">
          {LIENS.map((l) => (
            <NavLink key={l.to} to={l.to} end={l.exact} className={lienClasse}>
              {l.libelle}
            </NavLink>
          ))}
          <div className="my-2 border-t border-gray-100" />
          {compte}
        </nav>
      ) : null}
    </header>
  );
}

export function PiedDePageSite() {
  return (
    <footer className="mt-auto border-t border-gray-200 bg-white">
      <div className="mx-auto flex max-w-6xl flex-col gap-2 px-4 py-6 text-sm text-gray-600 sm:flex-row sm:items-center sm:justify-between">
        <p>Tunisia Jockey Club</p>
        <nav aria-label="Liens légaux" className="flex gap-4">
          <Link to="/mentions-legales" className="hover:text-gray-900 hover:underline">
            Mentions légales
          </Link>
        </nav>
      </div>
    </footer>
  );
}

export function CoqueSite({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col bg-gray-50">
      <a
        href="#contenu"
        className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-50 focus:rounded focus:bg-white focus:px-3 focus:py-2 focus:shadow"
      >
        Aller au contenu
      </a>
      <EnTeteSite />
      <main id="contenu" className="flex-1">
        {children}
      </main>
      <PiedDePageSite />
    </div>
  );
}
