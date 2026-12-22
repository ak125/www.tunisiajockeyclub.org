import { Form } from "react-router";
import { boutonPrincipal, champ, libelle } from "~/components/admin/saisie";
import { type Champ, type Fiche, type LigneReferentiel } from "~/shared/admin/referentiels";

interface Props {
  champs: Champ[];
  /** Fiche existante ; absente pour une création. */
  fiche?: Fiche;
  references: Partial<Record<"proprietaires" | "entraineurs", LigneReferentiel[]>>;
  enCours: boolean;
}

const valeur = (fiche: Fiche | undefined, nom: string) => {
  const v = fiche?.[nom];
  return v === null || v === undefined ? "" : String(v);
};

/**
 * Formulaire d'une fiche, construit d'après sa description. Les champs ne
 * sont pas contrôlés : après un refus de l'API, la saisie reste en place.
 */
export function FormulaireReferentiel({ champs, fiche, references, enCours }: Props) {
  return (
    <Form method="post" className="space-y-4 rounded-xl border border-gray-200 bg-white p-4 sm:p-6">
      <div className="grid gap-4 sm:grid-cols-2">
        {champs.map((c) => {
          const id = `champ-${c.nom}`;
          const aide = c.type === "texte" && c.aide ? `${id}-aide` : undefined;
          if (c.type === "case") {
            return (
              <label key={c.nom} htmlFor={id} className="flex items-center gap-2 text-sm text-gray-800 sm:col-span-2">
                <input
                  id={id}
                  name={c.nom}
                  type="checkbox"
                  defaultChecked={fiche ? fiche[c.nom] === true : c.parDefaut === true}
                  className="h-4 w-4 rounded border-gray-300"
                />
                {c.libelle}
              </label>
            );
          }
          const requis = "requis" in c && c.requis === true;
          return (
            <div key={c.nom}>
              <label htmlFor={id} className={libelle}>
                {c.libelle}
                {requis ? <span className="text-red-700"> *</span> : null}
              </label>
              {c.type === "choix" || c.type === "reference" ? (
                <select id={id} name={c.nom} defaultValue={valeur(fiche, c.nom)} className={champ}>
                  <option value="">—</option>
                  {c.type === "choix"
                    ? c.options.map((o) => (
                        <option key={o.valeur} value={o.valeur}>
                          {o.libelle}
                        </option>
                      ))
                    : (references[c.reference] ?? [])
                        .filter((r) => r.actif !== false || r.id === fiche?.[c.nom])
                        .map((r) => (
                          <option key={r.id} value={r.id}>
                            {r.libelle}
                            {r.actif === false ? " (inactif)" : ""}
                          </option>
                        ))}
                </select>
              ) : (
                <input
                  id={id}
                  name={c.nom}
                  type={c.type === "date" ? "date" : "text"}
                  inputMode={c.type === "entier" ? "numeric" : undefined}
                  maxLength={c.type === "texte" ? c.max : undefined}
                  required={requis}
                  defaultValue={valeur(fiche, c.nom)}
                  aria-describedby={aide}
                  className={champ}
                />
              )}
              {aide ? (
                <p id={aide} className="mt-1 text-xs text-gray-600">
                  {c.type === "texte" ? c.aide : null}
                </p>
              ) : null}
            </div>
          );
        })}
      </div>
      <p className="text-xs text-gray-600">
        <span className="text-red-700">*</span> obligatoire
      </p>
      <button type="submit" className={boutonPrincipal} disabled={enCours}>
        {enCours ? "Enregistrement…" : "Enregistrer la fiche"}
      </button>
    </Form>
  );
}
