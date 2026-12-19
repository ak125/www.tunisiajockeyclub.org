/**
 * Comptes contre une vraie base PostgreSQL (migrations appliquées).
 * Lancé par `npm run test:base`. Comptes en @example.invalid, supprimés à la
 * fin. Le test de concurrence désactive le temps du test les autres
 * administrateurs de la base de test, puis les réactive.
 */
import { randomUUID } from 'node:crypto';
import { BadRequestException, ConflictException } from '@nestjs/common';
import { AuthService } from '../auth/auth.service';
import { PrismaService } from '../prisma/prisma.service';
import { ComptesService } from './comptes.service';

if (!process.env.DATABASE_URL) {
  throw new Error('test:base demande DATABASE_URL (base de test migrée).');
}

const prisma = new PrismaService();
const comptes = new ComptesService(prisma);
const auth = new AuthService(prisma);
const x = randomUUID().slice(0, 8).toLowerCase();
const email = (n: string) => `test-${x}-${n}@example.invalid`;
const crees: string[] = [];
let auteur = '';

async function refus(p: Promise<unknown>): Promise<string[]> {
  try {
    await p;
  } catch (e) {
    if (e instanceof BadRequestException || e instanceof ConflictException) {
      return (e.getResponse() as { erreurs: string[] }).erreurs;
    }
    throw e;
  }
  throw new Error('action acceptée alors qu’elle devait être refusée');
}

async function creer(n: string, role: 'member' | 'operator' | 'admin') {
  const r = await comptes.creer(auteur, { email: email(n), nom: 'TEST', role });
  crees.push(r.id);
  return r;
}

beforeAll(async () => {
  const a = await prisma.user.create({
    data: { email: email('auteur'), password: 'x', role: 'admin' },
  });
  auteur = a.id;
  crees.push(a.id);
});

afterAll(async () => {
  await prisma.user.deleteMany({ where: { id: { in: crees } } });
  await prisma.$disconnect();
});

describe('comptes (base réelle)', () => {
  it('création : mot de passe provisoire, à changer, historisée ; e-mail unique', async () => {
    const { id, motDePasseProvisoire } = await creer('membre', 'member');
    expect(motDePasseProvisoire).toMatch(
      /^([A-Za-z2-9]{4}-){3}[A-Za-z2-9]{4}$/,
    );
    const u = await auth.verifierIdentifiants(
      email('membre'),
      motDePasseProvisoire,
    );
    expect(u).toMatchObject({
      id,
      role: 'member',
      doitChangerMotDePasse: true,
    });
    const fiche = await comptes.fiche(id);
    expect(fiche.historique).toEqual([
      expect.objectContaining({ action: 'creation', par: email('auteur') }),
    ]);
    expect(
      await refus(
        comptes.creer(auteur, {
          email: email('MEMBRE').toUpperCase(),
          role: 'member',
        }),
      ),
    ).toEqual(['Un compte utilise déjà cet e-mail.']);
    expect(
      await refus(
        comptes.creer(auteur, { email: 'pas-un-email', role: 'chef' }),
      ),
    ).toEqual([
      'E-mail : adresse invalide.',
      'Rôle : membre, opérateur ou administrateur.',
    ]);
  });

  it('changement de son mot de passe : actuel vérifié, provisoire levé', async () => {
    const { id, motDePasseProvisoire } = await creer('change', 'member');
    expect(
      await refus(auth.changerMotDePasse(id, 'faux', 'Nouveau-mot-de-passe-1')),
    ).toEqual(['Mot de passe actuel incorrect.']);
    await auth.changerMotDePasse(
      id,
      motDePasseProvisoire,
      'Nouveau-mot-de-passe-1',
    );
    expect(
      await auth.verifierIdentifiants(
        email('change'),
        'Nouveau-mot-de-passe-1',
      ),
    ).toMatchObject({ doitChangerMotDePasse: false });
    expect(
      await auth.verifierIdentifiants(email('change'), motDePasseProvisoire),
    ).toBeNull();
  });

  it('réinitialisation : sessions existantes fermées, nouveau provisoire ; pas sur soi', async () => {
    const { id } = await creer('reinit', 'operator');
    const avant = Date.now() - 1000;
    expect(await auth.utilisateurActif(id, avant)).not.toBeNull();
    const { motDePasseProvisoire } = await comptes.reinitialiser(auteur, id);
    expect(await auth.utilisateurActif(id, avant)).toBeNull();
    expect(
      await auth.verifierIdentifiants(email('reinit'), motDePasseProvisoire),
    ).toMatchObject({ doitChangerMotDePasse: true });
    expect(await refus(comptes.reinitialiser(auteur, auteur))).toEqual([
      'Pour votre propre compte, changez votre mot de passe depuis Mon espace.',
    ]);
  });

  it('rôle et activation : historisés ; pas sur son propre compte', async () => {
    const { id } = await creer('role', 'member');
    await comptes.modifier(auteur, id, {
      role: 'operator',
      actif: false,
      prenom: 'Sami',
    });
    const fiche = await comptes.fiche(id);
    expect(fiche).toMatchObject({
      role: 'operator',
      actif: false,
      prenom: 'Sami',
    });
    expect(fiche.historique.map((e) => e.action).sort()).toEqual([
      'creation',
      'desactivation',
      'identite',
      'role',
    ]);
    expect(
      await refus(comptes.modifier(auteur, auteur, { role: 'member' })),
    ).toEqual([
      'Vous ne pouvez pas retirer votre propre rôle ni désactiver votre compte.',
    ]);
    expect(
      await refus(comptes.modifier(auteur, auteur, { actif: false })),
    ).toHaveLength(1);
    await comptes.modifier(auteur, auteur, { prenom: 'Auteur' });
  });

  it('deux administrateurs qui se retirent en même temps : un seul y parvient', async () => {
    const autres = await prisma.user.findMany({
      where: { role: { in: ['admin', 'super_admin'] }, isActive: true },
      select: { id: true },
    });
    await prisma.user.updateMany({
      where: { id: { in: autres.map((o) => o.id) } },
      data: { isActive: false },
    });
    try {
      // Plusieurs manches : sans verrou, les deux retraits passent souvent.
      for (let manche = 0; manche < 5; manche++) {
        const a = await creer(`admin-a${manche}`, 'admin');
        const b = await creer(`admin-b${manche}`, 'admin');
        const issues = await Promise.allSettled([
          comptes.modifier(a.id, b.id, { role: 'member' }),
          comptes.modifier(b.id, a.id, { actif: false }),
        ]);
        expect(issues.filter((i) => i.status === 'fulfilled')).toHaveLength(1);
        const echec = issues.find(
          (i) => i.status === 'rejected',
        ) as PromiseRejectedResult;
        expect(
          (echec.reason as BadRequestException).getResponse(),
        ).toMatchObject({
          erreurs: ['Il doit rester au moins un administrateur actif.'],
        });
        expect(
          await prisma.user.count({
            where: { id: { in: [a.id, b.id] }, role: 'admin', isActive: true },
          }),
        ).toBe(1);
        await prisma.user.updateMany({
          where: { id: { in: [a.id, b.id] } },
          data: { isActive: false },
        });
      }
    } finally {
      await prisma.user.updateMany({
        where: { id: { in: autres.map((o) => o.id) } },
        data: { isActive: true },
      });
    }
  });
});
