import { dateHeureCourse, jourTunis } from './courses.service';

describe('dateHeureCourse', () => {
  it('recompose la date et l’heure locales de Tunis (UTC+1)', () => {
    // Ce que Prisma rend pour race_date = 2026-01-10 et race_time = 14:00.
    const jour = new Date('2026-01-10T00:00:00.000Z');
    const heure = new Date('1970-01-01T14:00:00.000Z');
    const d = dateHeureCourse(jour, heure);
    expect(d.toISOString()).toBe('2026-01-10T13:00:00.000Z');
    expect(Number.isNaN(d.getTime())).toBe(false);
  });

  it('change de jour correctement juste après minuit à Tunis', () => {
    const d = dateHeureCourse(
      new Date('2026-03-01T00:00:00.000Z'),
      new Date('1970-01-01T00:30:00.000Z'),
    );
    expect(d.toISOString()).toBe('2026-02-28T23:30:00.000Z');
  });
});

describe('jourTunis', () => {
  it('donne le jour civil de Tunis, pas celui du serveur', () => {
    // 23 h 30 UTC le 31 décembre = 0 h 30 le 1er janvier à Tunis.
    expect(jourTunis(new Date('2026-12-31T23:30:00.000Z'))).toBe('2027-01-01');
    expect(jourTunis(new Date('2026-06-15T10:00:00.000Z'))).toBe('2026-06-15');
  });
});
