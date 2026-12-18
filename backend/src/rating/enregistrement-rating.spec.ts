import { IFHARatingService } from './ifha-rating-simple.service';
import type { PrismaService } from '../prisma/prisma.service';
import type { IFHACacheService } from './ifha-cache.service';

/**
 * Faux client Prisma : les écritures faites dans la transaction ne sont
 * « validées » que si la fonction de transaction se termine sans erreur.
 */
function fausseBase(
  options: { echecCreation?: boolean; chevalAbsent?: boolean } = {},
) {
  const validees: string[] = [];
  const prisma = {
    $transaction: async (fn: (tx: unknown) => Promise<void>) => {
      const enCours: string[] = [];
      const tx = {
        $queryRaw: async () => (options.chevalAbsent ? [] : [{ id: 'c1' }]),
        horseRating: {
          updateMany: async () => enCours.push('désactiver'),
          create: async () => {
            if (options.echecCreation) throw new Error('écriture refusée');
            enCours.push('créer');
          },
        },
        horse: { update: async () => enCours.push('cheval') },
      };
      await fn(tx);
      validees.push(...enCours);
    },
  };
  const service = new IFHARatingService(
    prisma as unknown as PrismaService,
    {} as IFHACacheService,
  );
  return { service, validees };
}

describe('enregistrement d’un rating', () => {
  it('les trois écritures sont validées ensemble', async () => {
    const { service, validees } = fausseBase();
    await service.saveRating('c1', 75, 80, 3);
    expect(validees).toEqual(['désactiver', 'créer', 'cheval']);
  });

  it('une panne entre deux écritures n’en valide aucune et remonte l’erreur', async () => {
    const { service, validees } = fausseBase({ echecCreation: true });
    await expect(service.saveRating('c1', 75, 80, 3)).rejects.toThrow(
      'écriture refusée',
    );
    expect(validees).toEqual([]);
  });

  it('cheval inconnu : refus, rien d’écrit', async () => {
    const { service, validees } = fausseBase({ chevalAbsent: true });
    await expect(service.saveRating('c1', 75, 80, 3)).rejects.toThrow(
      'Cheval introuvable',
    );
    expect(validees).toEqual([]);
  });
});
