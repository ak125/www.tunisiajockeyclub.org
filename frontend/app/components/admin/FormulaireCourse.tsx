import { Form } from "react-router";
import { type Choix, type CourseDetail, enUnites } from "~/shared/admin/saisie-courses";
import { boutonPrincipal, champ, libelle } from "./saisie";

/** Fiche d'une course (création ou modification). */
export function FormulaireCourse({
  hippodromes,
  course,
  verrouille,
  enCours,
  intent,
}: {
  hippodromes: Choix["hippodromes"];
  course?: CourseDetail;
  /** Arrivée saisie : date, heure, hippodrome et numéro ne changent plus. */
  verrouille?: boolean;
  enCours: boolean;
  intent?: string;
}) {
  const v = (x: string | number | null | undefined) => (x == null ? "" : String(x));
  return (
    <Form method="post" className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      {intent ? <input type="hidden" name="intent" value={intent} /> : null}
      <label className={`${libelle} sm:col-span-2`}>
        Nom de la course
        <input name="nom" required minLength={2} maxLength={120} defaultValue={v(course?.nom)} className={champ} />
      </label>
      <label className={libelle}>
        Hippodrome
        <select name="hippodromeId" required disabled={verrouille} defaultValue={v(course?.hippodromeId)} className={champ}>
          <option value="">Choisir…</option>
          {hippodromes.map((h) => (
            <option key={h.id} value={h.id}>
              {h.nom}
            </option>
          ))}
        </select>
      </label>
      <label className={libelle}>
        Numéro de la course (C1, C2…)
        <input name="numero" type="number" required min={1} max={20} disabled={verrouille} defaultValue={v(course?.numero)} className={champ} />
      </label>
      <label className={libelle}>
        Date
        <input name="date" type="date" required disabled={verrouille} defaultValue={v(course?.date)} className={champ} />
      </label>
      <label className={libelle}>
        Heure de départ (heure de Tunis, facultative)
        <input name="heureDepart" type="time" disabled={verrouille} defaultValue={v(course?.heureDepart)} className={champ} />
      </label>
      <label className={libelle}>
        Distance (m)
        <input name="distanceM" type="number" required min={800} max={8000} step={1} defaultValue={v(course?.distanceM)} className={champ} />
      </label>
      <label className={libelle}>
        Partants maximum
        <input name="partantsMax" type="number" min={2} max={30} defaultValue={v(course?.partantsMax)} className={champ} />
      </label>
      <label className={libelle}>
        Piste
        <select name="piste" defaultValue={v(course?.piste)} className={champ}>
          <option value="">Non précisée</option>
          <option value="plat">Plat</option>
          <option value="obstacle">Obstacle</option>
        </select>
      </label>
      <label className={libelle}>
        Type (handicap, réclamer…)
        <input name="type" maxLength={40} defaultValue={v(course?.type)} className={champ} />
      </label>
      <label className={libelle}>
        Catégorie
        <input name="categorie" maxLength={40} defaultValue={v(course?.categorie)} className={champ} />
      </label>
      <label className={libelle}>
        Allocation (DT)
        <input name="allocation" inputMode="decimal" defaultValue={course ? enUnites(course.allocationMillimes) : ""} className={champ} />
      </label>
      <label className={`${libelle} sm:col-span-2`}>
        Conditions
        <textarea name="conditions" rows={3} maxLength={2000} defaultValue={v(course?.conditions)} className={champ} />
      </label>
      <div className="sm:col-span-2">
        <button type="submit" disabled={enCours} className={boutonPrincipal}>
          {enCours ? "Enregistrement…" : course ? "Enregistrer la fiche" : "Créer la course"}
        </button>
      </div>
    </Form>
  );
}
