import { Form } from "react-router";
import { type LigneArrivee, type Partant } from "~/shared/admin/saisie-courses";
import { boutonPrincipal, champ } from "./saisie";

/**
 * Arrivée : une ligne par partant. Laisser la place vide = non classé.
 * Ex æquo : même place pour les chevaux concernés, la place suivante saute
 * (1, 1, 3). Un cheval disqualifié garde la place où il a franchi la ligne.
 */
export function SaisieArrivee({
  partants,
  arrivee,
  correction,
  enCours,
}: {
  partants: Partant[];
  arrivee: LigneArrivee[];
  /** Une arrivée existe déjà : l'enregistrement est une correction, avec motif. */
  correction: boolean;
  enCours: boolean;
}) {
  const parCheval = new Map(arrivee.map((a) => [a.chevalId, a]));
  const courants = partants.filter((p) => !p.nonPartant);
  const v = (x: string | number | null | undefined) => (x == null ? "" : String(x));

  return (
    <Form method="post" className="space-y-3">
      <input type="hidden" name="intent" value="arrivee" />
      <p className="text-sm text-gray-600">
        Place vide : cheval non classé. Ex æquo : même place, puis la place suivante saute (1, 1, 3).
      </p>
      {courants.map((p) => {
        const a = parCheval.get(p.chevalId);
        const n = `arrivee.${p.chevalId}.`;
        return (
          <fieldset key={p.chevalId} className="grid grid-cols-2 gap-2 rounded-lg border border-gray-200 bg-white p-3 sm:grid-cols-12 sm:items-end">
            <legend className="sr-only">
              N° {p.numero} {p.cheval}
            </legend>
            <input type="hidden" name="arrivee.chevalId" value={p.chevalId} />
            <p className="col-span-2 text-sm font-medium text-gray-900 sm:col-span-4 sm:self-center">
              N° {p.numero ?? "?"} · {p.cheval}
            </p>
            <label className="text-xs font-medium text-gray-700 sm:col-span-2">
              Place
              <input name={`${n}place`} type="number" min={1} max={30} defaultValue={v(a?.place)} className={champ} />
            </label>
            <label className="text-xs font-medium text-gray-700 sm:col-span-2">
              Temps (s)
              <input name={`${n}tempsSecondes`} inputMode="decimal" defaultValue={v(a?.tempsSecondes)} className={champ} />
            </label>
            <label className="text-xs font-medium text-gray-700 sm:col-span-2">
              Écart (longueurs)
              <input name={`${n}longueurs`} inputMode="decimal" defaultValue={v(a?.longueurs)} className={champ} />
            </label>
            <label className="col-span-2 flex items-center gap-1 text-xs font-medium text-gray-700 sm:col-span-2">
              <input name={`${n}disqualifie`} type="checkbox" defaultChecked={a?.disqualifie ?? false} />
              Disqualifié
            </label>
            <label className="col-span-2 text-xs font-medium text-gray-700 sm:col-span-12">
              Motif de disqualification (si disqualifié)
              <input name={`${n}motifDisqualification`} maxLength={200} defaultValue={v(a?.motifDisqualification)} className={champ} />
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
