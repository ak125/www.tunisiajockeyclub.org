import { NotFoundException } from '@nestjs/common';
import { ProfilsController } from './profils.controller';
import { RatingService } from '../rating/rating-simple.service';

const course = {
  id: 'r1',
  name: 'Prix TEST',
  raceDate: new Date('2026-05-01'),
  prizeMoney: 1500,
};

function prismaFactice(over: Record<string, unknown> = {}) {
  return {
    horse: { findUnique: jest.fn(), findMany: jest.fn() },
    jockey: { findUnique: jest.fn() },
    trainer: { findUnique: jest.fn() },
    ...over,
  } as any;
}

describe('fiches publiques', () => {
  it('jockey : nom et licence, aucune coordonnée', async () => {
    const prisma = prismaFactice();
    prisma.jockey.findUnique.mockResolvedValue({
      id: 'j1',
      licenseNumber: 'TEST-J1',
      user: { firstName: 'TEST', lastName: 'Jockey' },
      raceEntries: [{ race: course, horse: { id: 'h1', name: 'CHEVAL TEST' } }],
    });
    const fiche = await new ProfilsController(prisma).jockey('j1');
    expect(fiche).toEqual({
      id: 'j1',
      full_name: 'TEST Jockey',
      license_number: 'TEST-J1',
      jockey_inscriptions: [
        {
          race: {
            id: 'r1',
            name: 'Prix TEST',
            date: '2026-05-01',
            prize: 1500,
          },
          horse: { id: 'h1', name: 'CHEVAL TEST' },
        },
      ],
    });
    // La requête ne demande jamais les coordonnées.
    const select = JSON.stringify(
      prisma.jockey.findUnique.mock.calls[0][0].select,
    );
    expect(select).not.toMatch(/email|phone|address/);
  });

  it('entraîneur et cheval : aucune coordonnée demandée', async () => {
    const prisma = prismaFactice();
    prisma.trainer.findUnique.mockResolvedValue({
      id: 't1',
      licenseNumber: 'TEST-T1',
      stableLocation: null,
      user: null,
      horses: [],
    });
    prisma.horse.findUnique.mockResolvedValue({
      id: 'h1',
      name: 'CHEVAL TEST',
      dateOfBirth: new Date('2020-01-01'),
      sex: null,
      color: null,
      sireName: null,
      damName: null,
      owner: null,
      trainer: null,
      raceEntries: [],
    });
    const c = new ProfilsController(prisma);
    expect((await c.entraineur('t1')).full_name).toBe('Entraîneur TEST-T1');
    expect((await c.cheval('h1')).birth_date).toBe('2020-01-01');
    for (const appel of [prisma.trainer.findUnique, prisma.horse.findUnique]) {
      expect(JSON.stringify(appel.mock.calls[0][0].select)).not.toMatch(
        /email|phone|address/,
      );
    }
  });

  it('fiche absente : 404', async () => {
    const prisma = prismaFactice();
    prisma.horse.findUnique.mockResolvedValue(null);
    await expect(
      new ProfilsController(prisma).cheval('x'),
    ).rejects.toBeInstanceOf(NotFoundException);
  });
});

describe('statistiques de ratings', () => {
  it('calculées sur les ratings enregistrés, sans valeur inventée', async () => {
    const prisma = prismaFactice();
    prisma.horse.findMany.mockResolvedValue([
      { id: 'a', name: 'A', currentRating: 92 },
      { id: 'b', name: 'B', currentRating: 75.5 },
      { id: 'c', name: 'C', currentRating: 58 },
    ]);
    const s = await new RatingService(prisma).getRatingStatistics();
    expect(s.averageRating).toBe(75.2);
    expect(s.totalHorsesRated).toBe(3);
    expect(s.ratingDistribution).toEqual({
      '90+': 1,
      '80-89': 0,
      '70-79': 1,
      '60-69': 0,
      '<60': 1,
    });
    // Deux appels donnent le même résultat (l'ancien code ajoutait du hasard).
    expect(await new RatingService(prisma).getRatingStatistics()).toEqual(s);
  });

  it('aucun rating : moyenne nulle, listes vides', async () => {
    const prisma = prismaFactice();
    prisma.horse.findMany.mockResolvedValue([]);
    const s = await new RatingService(prisma).getRatingStatistics();
    expect(s).toMatchObject({
      averageRating: null,
      totalHorsesRated: 0,
      topRated: [],
    });
  });
});
