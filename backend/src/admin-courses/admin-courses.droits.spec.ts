import 'reflect-metadata';
import { IS_PUBLIC_KEY } from '../auth/global-auth.guard';
import { ROLES_KEY } from '../auth/roles';
import { AdminCoursesController } from './admin-courses.controller';

describe('saisie des courses : droits', () => {
  it('toutes les routes sont réservées aux opérateurs et aux administrateurs', () => {
    expect(Reflect.getMetadata(ROLES_KEY, AdminCoursesController)).toEqual([
      'operator',
      'admin',
    ]);
    const methodes = Object.getOwnPropertyNames(
      AdminCoursesController.prototype,
    ).filter((m) => m !== 'constructor');
    expect(methodes.length).toBeGreaterThan(0);
    for (const m of methodes) {
      const handler = (
        AdminCoursesController.prototype as unknown as Record<string, object>
      )[m]!;
      expect(Reflect.getMetadata(IS_PUBLIC_KEY, handler)).toBeUndefined();
      expect(Reflect.getMetadata(ROLES_KEY, handler)).toBeUndefined();
    }
  });
});
