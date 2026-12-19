/**
 * Saisie des courses contre une vraie base PostgreSQL (migrations appliquées).
 * Lancé par `npm run test:base` (CI : après les migrations), jamais par `npm test`.
 * Chaque exécution crée ses propres données, préfixées TEST, et les supprime.
 */
import { randomUUID } from 'node:crypto';
import { BadRequestException, ConflictException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { IndicateursService } from '../monitoring/indicateurs.service';
import { AdminCoursesService } from './admin-courses.service';
import type { CourseSaisie } from './admin-courses.schemas';

if (!process.env.DATABASE_URL) {
  throw new Error('test:base demande DATABASE_URL (base de test migrée).');
}

const prisma = new PrismaService();
const service = new AdminCoursesService(prisma);
const suffixe = randomUUID().slice(0, 8);
const ids = {
  hippodrome: '',
  auteur: '',
  chevaux: [] as string[],
  jockeys: [] as string[],
};
const apresLaCourse = new Date('2030-01-02T12:00:00Z');

/** Message(s) du refus métier, ou de quoi faire échouer le test. */
async function refus(p: Promise<unknown>): Promise<string[]> {
  try {
    await p;
  } catch (e) {
    if (e instanceof BadRequestException || e instanceof ConflictException) {
      return (e.getResponse() as { erreurs: string[] }).erreurs;
    }
    throw e;
  }
  throw new Error('saisie acceptée alors qu’elle devait être refusée');
}

const course = (numero: number): CourseSaisie => ({
  hippodromeId: ids.hippodrome,
  date: '2030-01-01',
  heure: '15:30',
  numero,
  nom: `TEST Prix ${suffixe}`,
  distanceMetres: 1600,
  partantsMax: 10,
});
const partant = (i: number, autres: Record<string, unknown> = {}) => ({
  chevalId: ids.chevaux[i]!,
  jockeyId: ids.jockeys[i] ?? null,
  numero: i + 1,
  nonPartant: false,
  ...autres,
});
const ligne = (
  i: number,
  place: number,
  autres: Record<string, unknown> = {},
) => ({
  chevalId: ids.chevaux[i]!,
  place,
  disqualifie: false,
  ...autres,
});

beforeAll(async () => {
  const h = await prisma.racecourse.create({
    data: { name: `TEST Hippodrome ${suffixe}`, code: `T${suffixe}` },
  });
  ids.hippodrome = h.id;
  const u = await prisma.user.create({
    data: {
      email: `test-${suffixe}@exemple.test`,
      password: 'x',
      role: 'operator',
      firstName: 'TEST',
      lastName: 'Opérateur',
    },
  });
  ids.auteur = u.id;
  for (let i = 0; i < 4; i++) {
    const c = await prisma.horse.create({
      data: {
        name: `TEST Cheval ${i} ${suffixe}`,
        registrationNumber: `T${suffixe}-${i}`,
        dateOfBirth: new Date('2020-01-01'),
      },
    });
    ids.chevaux.push(c.id);
    const j = await prisma.jockey.create({
      data: { licenseNumber: `T${suffixe}-${i}` },
    });
    ids.jockeys.push(j.id);
  }
});

afterAll(async () => {
  await prisma.race.deleteMany({ where: { racecourseId: ids.hippodrome } });
  await prisma.horse.deleteMany({ where: { id: { in: ids.chevaux } } });
  await prisma.jockey.deleteMany({ where: { id: { in: ids.jockeys } } });
  await prisma.racecourse.delete({ where: { id: ids.hippodrome } });
  await prisma.user.delete({ where: { id: ids.auteur } });
  await prisma.$disconnect();
});

describe('saisie des courses (base réelle)', () => {
  let id = '';

  it('création ; même numéro le même jour sur le même hippodrome refusé', async () => {
    id = (await service.creer(course(1)))!.id;
    expect((await service.detail(id)).statut).toBe('scheduled');
    expect(await refus(service.creer(course(1)))).toEqual([
      'Une course porte déjà ce numéro, ce jour-là, sur cet hippodrome.',
    ]);
  });

  it('partants : enregistrés, puis liste remplacée ; un refus ne change rien', async () => {
    await service.enregistrerPartants(id, {
      partants: [0, 1, 2, 3].map((i) => partant(i)),
    });
    await service.enregistrerPartants(id, {
      partants: [
        partant(0),
        partant(1),
        partant(2, { nonPartant: true, motifNonPartant: 'Boiterie' }),
      ],
    });
    let d = await service.detail(id);
    expect(
      d.partants.map((p) => [p.numero, p.nonPartant, p.motifNonPartant]),
    ).toEqual([
      [1, false, null],
      [2, false, null],
      [3, true, 'Boiterie'],
    ]);

    expect(
      await refus(
        service.enregistrerPartants(id, {
          partants: [partant(0), partant(1, { jockeyId: ids.jockeys[0] })],
        }),
      ),
    ).toEqual(['Un jockey monte deux chevaux dans la même course.']);
    d = await service.detail(id);
    expect(d.partants).toHaveLength(3);
  });

  it('arrivée refusée avant le départ, et pour un non-partant', async () => {
    expect(
      await refus(
        service.enregistrerArrivee(
          id,
          { arrivee: [ligne(0, 1)] },
          ids.auteur,
          new Date('2030-01-01T14:00:00Z'),
        ),
      ),
    ).toEqual(['La course n’a pas encore eu lieu.']);
    expect(
      await refus(
        service.enregistrerArrivee(
          id,
          { arrivee: [ligne(2, 1)] },
          ids.auteur,
          apresLaCourse,
        ),
      ),
    ).toContain('Un cheval non partant ne peut pas figurer dans l’arrivée.');
  });

  it('arrivée avec ex æquo : enregistrée, course courue, historique ouvert', async () => {
    const r = await service.enregistrerArrivee(
      id,
      { arrivee: [ligne(0, 1), ligne(1, 1)] },
      ids.auteur,
      apresLaCourse,
    );
    expect(r.correction).toBe(false);
    const d = await service.detail(id);
    expect(d.statut).toBe('completed');
    expect(d.arrivee.map((a) => a.place)).toEqual([1, 1]);
    expect(d.historique).toEqual([
      expect.objectContaining({
        auteur: 'TEST Opérateur',
        motif: null,
        correction: false,
      }),
    ]);

    // La supervision ne voit pas un ex æquo comme une incohérence (base de test sans autre arrivée).
    const indicateurs = await new IndicateursService(prisma).lire(
      apresLaCourse,
    );
    expect(indicateurs.courses.arriveesIncoherentes).toBe(0);
  });

  it('après l’arrivée : partants et date figés, nom modifiable', async () => {
    expect(
      await refus(service.enregistrerPartants(id, { partants: [partant(0)] })),
    ).toEqual(['Arrivée déjà saisie : les partants ne changent plus.']);
    expect(
      await refus(service.modifier(id, { date: '2030-02-01' })),
    ).toHaveLength(1);
    await service.modifier(id, { nom: `TEST Grand Prix ${suffixe}` });
    expect((await service.detail(id)).nom).toBe(`TEST Grand Prix ${suffixe}`);
  });

  it('correction : motif obligatoire, puis arrivée remplacée et historisée', async () => {
    expect(
      await refus(
        service.enregistrerArrivee(
          id,
          { arrivee: [ligne(0, 1), ligne(1, 2)] },
          ids.auteur,
          apresLaCourse,
        ),
      ),
    ).toEqual([
      'Correction d’une arrivée déjà enregistrée : le motif est obligatoire (5 caractères au moins).',
    ]);

    const r = await service.enregistrerArrivee(
      id,
      {
        arrivee: [
          ligne(1, 1),
          ligne(0, 1, { disqualifie: true, motifDisqualification: 'Gêne' }),
        ],
        motif: 'Décision des commissaires',
      },
      ids.auteur,
      apresLaCourse,
    );
    expect(r.correction).toBe(true);
    const d = await service.detail(id);
    expect(d.arrivee).toEqual([
      expect.objectContaining({
        chevalId: ids.chevaux[1],
        place: 1,
        disqualifie: false,
      }),
      expect.objectContaining({
        chevalId: ids.chevaux[0],
        place: 1,
        disqualifie: true,
        motifDisqualification: 'Gêne',
      }),
    ]);
    expect(d.historique.map((h) => h.motif)).toEqual([
      'Décision des commissaires',
      null,
    ]);
  });

  it('deux corrections simultanées passent l’une après l’autre, sans arrivée mélangée', async () => {
    const corriger = (gagnant: number, autre: number) =>
      service.enregistrerArrivee(
        id,
        {
          arrivee: [ligne(gagnant, 1), ligne(autre, 2)],
          motif: `Correction ${gagnant}`,
        },
        ids.auteur,
        apresLaCourse,
      );
    await Promise.all([corriger(0, 1), corriger(1, 0)]);
    const d = await service.detail(id);
    expect(d.arrivee.map((a) => a.place)).toEqual([1, 2]);
    expect(d.historique).toHaveLength(4);
    // L'arrivée en base est celle de la dernière correction enregistrée.
    const derniere = d.historique[0]!.motif;
    expect(d.arrivee[0]!.chevalId).toBe(
      ids.chevaux[derniere === 'Correction 0' ? 0 : 1],
    );
  });

  it('course annulée : pas d’arrivée ; rétablie, elle redevient programmée', async () => {
    const autre = (await service.creer(course(2)))!.id;
    await service.modifier(autre, { statut: 'cancelled' });
    expect(
      await refus(
        service.enregistrerArrivee(
          autre,
          { arrivee: [ligne(0, 1)] },
          ids.auteur,
          apresLaCourse,
        ),
      ),
    ).toEqual(['Course annulée : pas d’arrivée.']);
    await service.modifier(autre, { statut: 'scheduled' });
    expect((await service.detail(autre)).statut).toBe('scheduled');
  });
});
