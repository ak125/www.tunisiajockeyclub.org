/** Mot de passe provisoire, affiché une seule fois après création ou réinitialisation. */
export function MotDePasseProvisoire({ identifiant, motDePasse }: { identifiant: string; motDePasse: string }) {
  return (
    <div role="status" className="mb-4 rounded-xl border border-green-300 bg-green-50 p-4 text-sm text-green-950">
      <p className="font-semibold">Mot de passe provisoire de {identifiant} :</p>
      <p className="my-2 select-all break-all rounded-md bg-white px-3 py-2 font-mono text-lg tracking-wider text-gray-900">
        {motDePasse}
      </p>
      <p>
        Transmettez-le à la personne par un moyen sûr. Il ne sera plus affiché : en cas de perte, réinitialisez-le. La
        personne devra en choisir un autre à sa première connexion.
      </p>
    </div>
  );
}
