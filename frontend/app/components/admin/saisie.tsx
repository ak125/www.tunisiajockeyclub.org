import { Link } from "react-router";

/** Éléments communs aux pages de saisie des courses. */

/** Étape du fil d'Ariane : un lien, ou la page courante (sans lien). */
export interface Etape {
  libelle: string;
  lien?: string;
}

/** Fil d'Ariane des pages de saisie, à partir de « Mon espace ». */
export function FilArianeAdmin({ etapes }: { etapes: Etape[] }) {
  return (
    <nav className="mb-4 text-sm" aria-label="Fil d'Ariane">
      <Link to="/dashboard" className="text-blue-700 hover:underline">
        Mon espace
      </Link>
      {etapes.map((e) => (
        <span key={e.libelle}>
          <span aria-hidden="true"> / </span>
          {e.lien ? (
            <Link to={e.lien} className="text-blue-700 hover:underline">
              {e.libelle}
            </Link>
          ) : (
            <span className="text-gray-600">{e.libelle}</span>
          )}
        </span>
      ))}
    </nav>
  );
}

/** Fil d'Ariane de la saisie des courses ; sans `courant`, on est sur la liste. */
export function FilAriane({ courant }: { courant?: string }) {
  return (
    <FilArianeAdmin
      etapes={
        courant
          ? [{ libelle: "Saisie des courses", lien: "/admin/courses" }, { libelle: courant }]
          : [{ libelle: "Saisie des courses" }]
      }
    />
  );
}

export function ListeErreurs({ erreurs }: { erreurs?: string[] }) {
  if (!erreurs?.length) return null;
  return (
    <div role="alert" className="mb-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-900">
      <p className="font-semibold">Saisie refusée :</p>
      <ul className="mt-1 list-disc pl-5">
        {erreurs.map((e) => (
          <li key={e}>{e}</li>
        ))}
      </ul>
    </div>
  );
}

export function Confirmation({ message }: { message?: string | null }) {
  if (!message) return null;
  return (
    <p role="status" className="mb-4 rounded-lg border border-green-200 bg-green-50 p-3 text-sm text-green-900">
      {message}
    </p>
  );
}

export const champ =
  "mt-1 block w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 focus:border-blue-600 focus:outline-none focus:ring-1 focus:ring-blue-600";
export const libelle = "block text-sm font-medium text-gray-800";
export const boutonPrincipal =
  "rounded-lg bg-blue-700 px-4 py-2 text-sm font-medium text-white hover:bg-blue-800 disabled:opacity-60";
export const boutonSecondaire =
  "rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-800 hover:border-blue-600";
