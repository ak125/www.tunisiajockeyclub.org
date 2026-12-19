import { useState } from "react";
import { Form } from "react-router";
import { type Partant, type Referentiels } from "~/shared/admin/saisie-courses";
import { boutonPrincipal, boutonSecondaire, champ } from "./saisie";

type Ligne = Partant & { cle: number };

const vide = (cle: number, numero: number): Ligne => ({
  cle,
  chevalId: "",
  jockeyId: null,
  numero,
  corde: null,
  poidsKg: null,
  nonPartant: false,
  motifNonPartant: null,
});

/**
 * Partants d'une course : une ligne par cheval. Enregistrer remplace la liste
 * entière (un cheval retiré de la liste est désinscrit).
 */
export function SaisiePartants({
  partants,
  referentiels,
  modifiable,
  enCours,
}: {
  partants: Partant[];
  referentiels: Pick<Referentiels, "chevaux" | "jockeys">;
  modifiable: boolean;
  enCours: boolean;
}) {
  const [lignes, setLignes] = useState<Ligne[]>(() =>
    partants.length ? partants.map((p, i) => ({ ...p, cle: i })) : [vide(0, 1)],
  );
  const ajouter = () =>
    setLignes((l) => [...l, vide(Math.max(-1, ...l.map((x) => x.cle)) + 1, l.length + 1)]);
  const retirer = (cle: number) => setLignes((l) => l.filter((x) => x.cle !== cle));
  const v = (x: string | number | null | undefined) => (x == null ? "" : String(x));

  return (
    <Form method="post">
      <input type="hidden" name="intent" value="partants" />
      <fieldset disabled={!modifiable} className="space-y-3">
        <legend className="sr-only">Partants</legend>
        {lignes.map((l, i) => (
          <div key={l.cle} className="grid grid-cols-2 gap-2 rounded-lg border border-gray-200 bg-white p-3 sm:grid-cols-12 sm:items-end">
            <label className="col-span-1 text-xs font-medium text-gray-700 sm:col-span-1">
              N°
              <input name={`partants.${i}.numero`} type="number" min={1} max={30} required defaultValue={v(l.numero)} className={champ} />
            </label>
            <label className="col-span-1 text-xs font-medium text-gray-700 sm:col-span-4">
              Cheval
              <select name={`partants.${i}.chevalId`} defaultValue={l.chevalId} className={champ}>
                <option value="">Choisir…</option>
                {referentiels.chevaux.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nom} ({c.immatriculation})
                  </option>
                ))}
              </select>
            </label>
            <label className="col-span-2 text-xs font-medium text-gray-700 sm:col-span-3">
              Jockey
              <select name={`partants.${i}.jockeyId`} defaultValue={l.jockeyId ?? ""} className={champ}>
                <option value="">Non déclaré</option>
                {referentiels.jockeys.map((j) => (
                  <option key={j.id} value={j.id}>
                    {j.nom}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-xs font-medium text-gray-700 sm:col-span-1">
              Corde
              <input name={`partants.${i}.corde`} type="number" min={1} max={30} defaultValue={v(l.corde)} className={champ} />
            </label>
            <label className="text-xs font-medium text-gray-700 sm:col-span-1">
              Poids (kg)
              <input name={`partants.${i}.poidsKg`} inputMode="decimal" defaultValue={v(l.poidsKg)} className={champ} />
            </label>
            <div className="col-span-2 flex items-center justify-between gap-2 sm:col-span-2 sm:justify-end">
              <label className="flex items-center gap-1 text-xs font-medium text-gray-700">
                <input name={`partants.${i}.nonPartant`} type="checkbox" defaultChecked={l.nonPartant} />
                Non partant
              </label>
              {modifiable ? (
                <button type="button" onClick={() => retirer(l.cle)} className="text-xs font-medium text-red-700 hover:underline">
                  Retirer
                </button>
              ) : null}
            </div>
            <label className="col-span-2 text-xs font-medium text-gray-700 sm:col-span-12">
              Motif de non-partant (si non partant)
              <input name={`partants.${i}.motifNonPartant`} maxLength={200} defaultValue={v(l.motifNonPartant)} className={champ} />
            </label>
          </div>
        ))}
      </fieldset>
      {modifiable ? (
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" onClick={ajouter} className={boutonSecondaire}>
            Ajouter un partant
          </button>
          <button type="submit" disabled={enCours} className={boutonPrincipal}>
            {enCours ? "Enregistrement…" : "Enregistrer les partants"}
          </button>
        </div>
      ) : null}
    </Form>
  );
}
