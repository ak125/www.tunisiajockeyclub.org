import { PlanDuSiteController, PLAFOND } from './plan-du-site.controller';

describe('PlanDuSiteController', () => {
  const prisma = {
    race: { findMany: vi.fn() },
    horse: { findMany: vi.fn() },
    jockey: { findMany: vi.fn() },
    trainer: { findMany: vi.fn() },
  };
  const controleur = new PlanDuSiteController(prisma as never);

  beforeEach(() => {
    prisma.race.findMany.mockResolvedValue([
      { id: 'c1', updatedAt: new Date('2026-12-19T22:30:00Z') },
    ]);
    prisma.horse.findMany.mockResolvedValue([{ id: 'h1', updatedAt: null }]);
    prisma.jockey.findMany.mockResolvedValue([{ id: 'j1' }]);
    prisma.trainer.findMany.mockResolvedValue([{ id: 't1' }]);
  });

  it('renvoie seulement identifiants et dates, au format AAAA-MM-JJ', async () => {
    await expect(controleur.plan()).resolves.toEqual({
      courses: [{ id: 'c1', modifie: '2026-12-19' }],
      chevaux: [{ id: 'h1', modifie: null }],
      jockeys: [{ id: 'j1', modifie: null }],
      entraineurs: [{ id: 't1', modifie: null }],
    });
  });

  it('exclut les courses annulées et plafonne chaque liste', async () => {
    await controleur.plan();
    type Requete = { where?: unknown; take: number; select: object };
    const premiereRequete = (m: {
      findMany: { mock: { calls: unknown[][] } };
    }) => m.findMany.mock.calls[0]?.[0] as Requete;
    expect(premiereRequete(prisma.race).where).toEqual({
      status: { notIn: ['cancelled', 'canceled'] },
    });
    for (const m of [
      prisma.race,
      prisma.horse,
      prisma.jockey,
      prisma.trainer,
    ]) {
      expect(premiereRequete(m).take).toBe(PLAFOND);
      expect(Object.keys(premiereRequete(m).select)).not.toContain('email');
    }
  });
});
