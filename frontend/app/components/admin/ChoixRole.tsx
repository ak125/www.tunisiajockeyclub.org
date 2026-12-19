import { champ, libelle } from "~/components/admin/saisie";
import { DESCRIPTIONS_ROLE, LIBELLES_ROLE, ROLES_COMPTE, type RoleCompte } from "~/shared/admin/comptes";

export function ChoixRole({ defaut }: { defaut: RoleCompte }) {
  return (
    <div>
      <label htmlFor="role" className={libelle}>
        Rôle
      </label>
      <select id="role" name="role" defaultValue={defaut} aria-describedby="role-aide" className={champ}>
        {ROLES_COMPTE.map((r) => (
          <option key={r} value={r}>
            {LIBELLES_ROLE[r]}
          </option>
        ))}
      </select>
      <ul id="role-aide" className="mt-1 space-y-0.5 text-xs text-gray-600">
        {ROLES_COMPTE.map((r) => (
          <li key={r}>
            {LIBELLES_ROLE[r]} : {DESCRIPTIONS_ROLE[r]}
          </li>
        ))}
      </ul>
    </div>
  );
}
