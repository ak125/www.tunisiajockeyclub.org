import 'reflect-metadata';
import { NotFoundException } from '@nestjs/common';
import { IS_PUBLIC_KEY } from '../auth/global-auth.guard';
import { ROLES_KEY } from '../auth/roles';
import { ReferentielsController, TypePipe } from './referentiels.controller';

describe('référentiels : droits', () => {
  it('toutes les routes sont réservées aux opérateurs et aux administrateurs', () => {
    expect(Reflect.getMetadata(ROLES_KEY, ReferentielsController)).toEqual([
      'operator',
      'admin',
    ]);
    const proto = ReferentielsController.prototype as unknown as Record<
      string,
      object
    >;
    for (const m of Object.getOwnPropertyNames(proto).filter(
      (n) => n !== 'constructor',
    )) {
      expect(Reflect.getMetadata(IS_PUBLIC_KEY, proto[m]!)).toBeUndefined();
      expect(Reflect.getMetadata(ROLES_KEY, proto[m]!)).toBeUndefined();
    }
  });

  it('seuls les cinq référentiels sont accessibles ; un autre type est une 404', () => {
    const pipe = new TypePipe();
    for (const t of [
      'hippodromes',
      'chevaux',
      'jockeys',
      'entraineurs',
      'proprietaires',
    ]) {
      expect(pipe.transform(t)).toBe(t);
    }
    for (const t of ['users', 'sessions', 'race', '']) {
      expect(() => pipe.transform(t)).toThrow(NotFoundException);
    }
  });
});
