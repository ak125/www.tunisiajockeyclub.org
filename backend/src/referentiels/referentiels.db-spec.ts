/**
 * Référentiels contre une vraie base PostgreSQL (migrations appliquées).
 * Lancé par `npm run test:base`. Données préfixées TEST, supprimées à la fin.
 */
import { randomUUID } from 'node:crypto';
import { BadRequestException, ConflictException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { ReferentielsService } from './referentiels.service';

if (!process.env.DATABASE_URL) {
  throw new Error('test:base demande DATABASE_URL (base de test migrée).');
}

const prisma = new PrismaService();
const service = new ReferentielsService(prisma);
const x = randomUUID().slice(0, 8).toUpperCase();
const crees: { type: string; id: string }[] = [];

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

async function creer(
  type: Parameters<ReferentielsService['creer']>[0],
  corps: object,
) {
  const { id } = await service.creer(type, corps);
  crees.push({ type, id });
  return id;
}

afterAll(async () => {
  const ids = (t: string) => crees.filter((c) => c.type === t).map((c) => c.id);
  await prisma.horse.deleteMany({ where: { id: { in: ids('chevaux') } } });
  await prisma.owner.deleteMany({
    where: { id: { in: ids('proprietaires') } },
  });
  await prisma.trainer.deleteMany({
    where: { id: { in: ids('entraineurs') } },
  });
  await prisma.jockey.deleteMany({ where: { id: { in: ids('jockeys') } } });
  await prisma.racecourse.deleteMany({
    where: { id: { in: ids('hippodromes') } },
  });
  await prisma.$disconnect();
});

describe('référentiels (base réelle)', () => {
  it('hippodrome : création, code en double refusé, code mal formé refusé', async () => {
    const id = await creer('hippodromes', {
      nom: 'TEST Hippodrome',
      code: `T-${x}`,
      ville: 'Tunis',
    });
    expect(await service.fiche('hippodromes', id)).toMatchObject({
      nom: 'TEST Hippodrome',
      code: `T-${x}`,
      ville: 'Tunis',
      capacite: null,
    });
    expect(
      await refus(
        service.creer('hippodromes', { nom: 'TEST Autre', code: `T-${x}` }),
      ),
    ).toEqual(['Un hippodrome porte déjà ce code.']);
    expect(
      await refus(
        service.creer('hippodromes', { nom: 'TEST', code: 'minuscules' }),
      ),
    ).toEqual(['Code : majuscules, chiffres et tirets.']);
  });

  it('jockey : nom à lui, sans compte du site ; licence unique ; poids décimal', async () => {
    const id = await creer('jockeys', {
      prenom: 'TEST',
      nom: 'Jockey Saisi',
      licence: `TJ-${x}`,
      poidsKg: 54.5,
    });
    expect(await service.fiche('jockeys', id)).toMatchObject({
      prenom: 'TEST',
      nom: 'Jockey Saisi',
      poidsKg: 54.5,
      actif: true,
    });
    expect(
      await refus(
        service.creer('jockeys', { nom: 'Autre', licence: `TJ-${x}` }),
      ),
    ).toEqual(['Un jockey porte déjà cette licence.']);
    const liste = await service.liste('jockeys');
    expect(liste.find((l) => l.id === id)).toMatchObject({
      libelle: 'TEST Jockey Saisi',
      detail: `Licence TJ-${x}`,
    });
  });

  it('propriétaire : un nom ou une écurie au moins, aussi après modification', async () => {
    expect(
      await refus(service.creer('proprietaires', { couleurs: 'Rouge' })),
    ).toEqual(['Donnez au moins un nom ou une écurie.']);
    const id = await creer('proprietaires', { ecurie: `TEST Écurie ${x}` });
    expect(
      await refus(service.modifier('proprietaires', id, { ecurie: '' })),
    ).toEqual(['Donnez au moins un nom ou une écurie.']);
  });

  it('cheval : propriétaire et entraîneur liés ; référence inconnue et date future refusées ; désactivation', async () => {
    const proprietaire = await creer('proprietaires', {
      nom: 'TEST Propriétaire',
    });
    const entraineur = await creer('entraineurs', {
      nom: 'TEST Entraîneur',
      licence: `TE-${x}`,
    });
    const id = await creer('chevaux', {
      nom: 'TEST Cheval Saisi',
      immatriculation: `TC-${x}`,
      dateNaissance: '2021-04-01',
      sexe: 'F',
      proprietaireId: proprietaire,
      entraineurId: entraineur,
    });
    expect(await service.fiche('chevaux', id)).toMatchObject({
      dateNaissance: '2021-04-01',
      sexe: 'F',
      proprietaireId: proprietaire,
      entraineurId: entraineur,
      actif: true,
    });
    expect(
      await refus(
        service.modifier('chevaux', id, { proprietaireId: randomUUID() }),
      ),
    ).toEqual(['Propriétaire ou entraîneur inconnu.']);
    expect(
      await refus(
        service.modifier('chevaux', id, { dateNaissance: '2999-01-01' }),
      ),
    ).toEqual(['Date de naissance dans le futur.']);
    expect(await refus(service.modifier('chevaux', id, { sexe: 'X' }))).toEqual(
      ['Sexe : M (mâle), F (femelle) ou H (hongre).'],
    );
    await service.modifier('chevaux', id, {
      actif: false,
      proprietaireId: null,
    });
    expect(await service.fiche('chevaux', id)).toMatchObject({
      actif: false,
      proprietaireId: null,
      nom: 'TEST Cheval Saisi',
    });
  });

  it('champ d’un autre type ignoré : pas d’écriture hors des colonnes prévues', async () => {
    const id = await creer('jockeys', {
      nom: 'TEST Jockey Deux',
      licence: `TJ2-${x}`,
      userId: randomUUID(),
      wins: 99,
    });
    const ligne = await prisma.jockey.findUniqueOrThrow({ where: { id } });
    expect(ligne.userId).toBeNull();
    expect(ligne.wins).toBe(0);
  });
});
