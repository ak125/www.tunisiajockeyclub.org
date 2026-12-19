import { Link } from "react-router";

/** Éléments communs aux pages de saisie des courses. */

/** Fil d'Ariane ; sans `courant`, on est sur la liste des courses. */
export function FilAriane({ courant }: { courant?: string }) {
  return (
    <nav className="mb-4 text-sm" aria-label="Fil d'Ariane">
      <Link to="/dashboard" className="text-blue-700 hover:underline">
        Mon espace
      </Link>
      <span aria-hidden="true"> / </span>
      {courant ? (
        <>
          <Link to="/admin/courses" className="text-blue-700 hover:underline">
            Saisie des courses
          </Link>
          <span aria-hidden="true"> / </span>
          <span className="text-gray-600">{courant}</span>
        </>
      ) : (
        <span className="text-gray-600">Saisie des courses</span>
      )}
    </nav>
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
