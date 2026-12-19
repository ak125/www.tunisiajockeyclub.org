import 'reflect-metadata';
import {
  IS_PUBLIC_KEY,
  MOT_DE_PASSE_PROVISOIRE_KEY,
} from '../auth/global-auth.guard';
import { ROLES_KEY } from '../auth/roles';
import { ComptesController } from './comptes.controller';
import { motDePasseProvisoire } from './comptes.service';

describe('comptes : droits', () => {
  it('toutes les routes sont réservées aux administrateurs', () => {
    expect(Reflect.getMetadata(ROLES_KEY, ComptesController)).toEqual([
      'admin',
    ]);
    const proto = ComptesController.prototype as unknown as Record<
      string,
      object
    >;
    for (const m of Object.getOwnPropertyNames(proto).filter(
      (n) => n !== 'constructor',
    )) {
      expect(Reflect.getMetadata(IS_PUBLIC_KEY, proto[m]!)).toBeUndefined();
      expect(Reflect.getMetadata(ROLES_KEY, proto[m]!)).toBeUndefined();
      expect(
        Reflect.getMetadata(MOT_DE_PASSE_PROVISOIRE_KEY, proto[m]!),
      ).toBeUndefined();
    }
  });

  it('mot de passe provisoire : lisible, sans caractère ambigu, jamais deux fois le même', () => {
    const vus = new Set<string>();
    for (let i = 0; i < 200; i++) {
      const m = motDePasseProvisoire();
      expect(m).toMatch(
        /^([A-HJ-NP-Za-km-z2-9]{4}-){3}[A-HJ-NP-Za-km-z2-9]{4}$/,
      );
      vus.add(m);
    }
    expect(vus.size).toBe(200);
  });
});
