import { Form } from "react-router";
import { enUnites, ISSUES_ARRIVEE, type Partant } from "~/shared/admin/saisie-courses";
import { boutonPrincipal, champ } from "./saisie";

/**
 * Arrivée : une ligne par partant (les non-partants ne figurent pas).
 * Classé ou disqualifié : une place, ex æquo possibles (même place, la
 * suivante saute : 1, 1, 3). Un disqualifié garde la place où il a franchi
 * la ligne. Non classé (tombé, arrêté…) : pas de place.
 */
export function SaisieArrivee({
  partants,
  correction,
  enCours,
}: {
  partants: Partant[];
  /** Résultat officiel : l'enregistrement est une correction, avec motif. */
  correction: boolean;
  enCours: boolean;
}) {
  const courants = partants.filter((p) => p.statut !== "non_partant");
  const v = (x: string | number | null | undefined) => (x == null ? "" : String(x));

  return (
    <Form method="post" className="space-y-3">
      <input type="hidden" name="intent" value={correction ? "correction" : "arrivee"} />
      <p className="text-sm text-gray-600">
        Ex æquo : même place, puis la place suivante saute (1, 1, 3). Un cheval non classé n'a pas de place.
      </p>
      {courants.map((p) => {
        const n = `arrivee.${p.partantId}.`;
        const issue = p.statut === "declare" ? "couru" : p.statut;
        return (
          <fieldset key={p.partantId} className="grid grid-cols-2 gap-2 rounded-lg border border-gray-200 bg-white p-3 sm:grid-cols-12 sm:items-end">
            <legend className="sr-only">
              N° {p.dossard ?? "?"} {p.cheval}
            </legend>
            <p className="col-span-2 text-sm font-medium text-gray-900 sm:col-span-3 sm:self-center">
              N° {p.dossard ?? "?"} · {p.cheval}
            </p>
            <label className="col-span-2 text-xs font-medium text-gray-700 sm:col-span-3">
              Issue
              <select name={`${n}issue`} defaultValue={issue} className={champ}>
                {Object.entries(ISSUES_ARRIVEE).map(([valeur, libelle]) => (
                  <option key={valeur} value={valeur}>
                    {libelle}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-xs font-medium text-gray-700 sm:col-span-2">
              Place
              <input name={`${n}place`} type="number" min={1} max={30} defaultValue={v(p.placeArrivee)} className={champ} />
            </label>
            <label className="text-xs font-medium text-gray-700 sm:col-span-2">
              Temps (s)
              <input name={`${n}temps`} inputMode="decimal" defaultValue={enUnites(p.tempsMs)} className={champ} />
            </label>
            <label className="col-span-2 text-xs font-medium text-gray-700 sm:col-span-2">
              Écart au cheval précédent (« 1 L ½ », « courte tête »)
              <input name={`${n}ecart`} maxLength={40} defaultValue={v(p.ecartTexte)} className={champ} />
            </label>
            <label className="col-span-2 text-xs font-medium text-gray-700 sm:col-span-12">
              Motif (disqualification, chute…)
              <input name={`${n}motif`} maxLength={200} defaultValue={v(p.motif)} className={champ} />
            </label>
          </fieldset>
        );
      })}
      {correction ? (
        <label className="block text-sm font-medium text-gray-800">
          Motif de la correction (obligatoire, conservé dans l'historique)
          <textarea name="motif" required minLength={5} maxLength={500} rows={2} className={champ} />
        </label>
      ) : null}
      <button type="submit" disabled={enCours} className={boutonPrincipal}>
        {enCours ? "Enregistrement…" : correction ? "Enregistrer la correction" : "Enregistrer l'arrivée"}
      </button>
    </Form>
  );
}
