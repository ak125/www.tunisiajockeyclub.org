import { AlertTriangle, SearchX } from "lucide-react";
import { Link, useRevalidator } from "react-router";

interface Retour {
  vers: string;
  libelle: string;
}

/** Source en panne : message honnête et bouton Réessayer, aucune donnée de secours. */
export function Indisponible({ titre, texte, retour }: { titre: string; texte: string; retour: Retour }) {
  const revalidator = useRevalidator();
  const enCours = revalidator.state === "loading";
  return (
    <div className="min-h-screen bg-gray-50 flex items-center justify-center px-4">
      <div className="text-center max-w-md" role="alert">
        <AlertTriangle className="h-16 w-16 text-amber-400 mx-auto mb-4" aria-hidden="true" />
        <h2 className="text-2xl font-bold text-gray-900 mb-2">{titre}</h2>
        <p className="text-gray-600 mb-6">{texte}</p>
        <button
          type="button"
          onClick={() => revalidator.revalidate()}
          disabled={enCours}
          className="px-4 py-2 rounded-lg bg-blue-600 text-white font-medium hover:bg-blue-700 disabled:opacity-60"
        >
          {enCours ? "Chargement…" : "Réessayer"}
        </button>
        <div className="mt-4">
          <Link to={retour.vers} className="text-blue-600 hover:underline">
            {retour.libelle}
          </Link>
        </div>
      </div>
    </div>
  );
}

/** Ressource absente (404). */
export function Introuvable({ titre, retour }: { titre: string; retour: Retour }) {
  return (
    <div className="min-h-screen bg-gray-50 flex items-center justify-center px-4">
      <div className="text-center">
        <SearchX className="h-16 w-16 text-gray-300 mx-auto mb-4" aria-hidden="true" />
        <h2 className="text-2xl font-bold text-gray-900 mb-2">{titre}</h2>
        <Link to={retour.vers} className="text-blue-600 hover:underline">
          {retour.libelle}
        </Link>
      </div>
    </div>
  );
}
