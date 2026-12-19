import { type MetaFunction } from "react-router";

export const meta: MetaFunction = () => [
  { title: "Mentions légales | Tunisia Jockey Club" },
  { name: "description", content: "Mentions légales et données personnelles du site Tunisia Jockey Club." },
];

/**
 * Mentions légales. Seuls les faits techniques vérifiables sont écrits ici.
 * Les informations d'identification (raison sociale, adresse, registre,
 * responsable de publication, hébergeur) doivent être fournies par le club :
 * l'ancienne page les inventait (« Registre 1888/001/TJC », « IFHA Member
 * ID TUN001 »).
 */
function AFournir({ children }: { children: React.ReactNode }) {
  return <span className="rounded bg-amber-50 px-1 text-amber-900">{children} (à fournir par le club)</span>;
}

export default function MentionsLegales() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-8">
      <h1 className="mb-6 text-3xl font-bold text-gray-900">Mentions légales</h1>

      <section className="mb-8">
        <h2 className="mb-2 text-xl font-semibold text-gray-900">Éditeur</h2>
        <ul className="space-y-1 text-gray-700">
          <li>Tunisia Jockey Club</li>
          <li>
            Forme juridique, adresse et identifiant : <AFournir>informations officielles</AFournir>
          </li>
          <li>
            Responsable de la publication : <AFournir>nom et fonction</AFournir>
          </li>
          <li>
            Contact : <AFournir>adresse électronique de contact</AFournir>
          </li>
        </ul>
      </section>

      <section className="mb-8">
        <h2 className="mb-2 text-xl font-semibold text-gray-900">Hébergement</h2>
        <p className="text-gray-700">
          <AFournir>nom et adresse de l'hébergeur, connus à la mise en ligne</AFournir>
        </p>
      </section>

      <section className="mb-8">
        <h2 className="mb-2 text-xl font-semibold text-gray-900">Données personnelles</h2>
        <div className="space-y-2 text-gray-700">
          <p>
            Le site public se consulte sans compte. Les comptes membres sont créés par le club ; ils enregistrent
            une adresse électronique, un nom et un mot de passe chiffré, utilisés uniquement pour la connexion.
          </p>
          <p>
            Les fiches publiques des chevaux, jockeys et entraîneurs n'affichent aucune coordonnée personnelle
            (adresse électronique, téléphone, adresse postale).
          </p>
          <p>
            Pour toute demande d'accès, de rectification ou de suppression : <AFournir>adresse de contact</AFournir>.
          </p>
        </div>
      </section>

      <section className="mb-8">
        <h2 className="mb-2 text-xl font-semibold text-gray-900">Cookies</h2>
        <p className="text-gray-700">
          Un seul cookie, technique : <code className="rounded bg-gray-100 px-1">tjc.sid</code>, posé à la
          connexion pour maintenir la session d'un membre et supprimé à la déconnexion. Aucun cookie de mesure
          d'audience ni de publicité.
        </p>
      </section>
    </div>
  );
}
