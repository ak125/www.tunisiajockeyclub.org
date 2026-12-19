import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { dateHeureCourse } from '../courses/courses.service';
import type {
  Arrivee,
  CourseModification,
  CourseSaisie,
  Partants,
} from './admin-courses.schemas';
import { verifierArrivee, verifierPartants } from './regles';

type Tx = Prisma.TransactionClient;

const nomPersonne = (
  u: { firstName: string | null; lastName: string | null } | null,
) => `${u?.firstName ?? ''} ${u?.lastName ?? ''}`.trim() || null;

const versJour = (d: Date) => d.toISOString().slice(0, 10);
const versHeure = (d: Date) => d.toISOString().slice(11, 16);
const nombre = (d: Prisma.Decimal | null) => (d == null ? null : Number(d));

/** Refus métier : 400 avec la liste des erreurs, affichable telle quelle. */
function refus(erreurs: string[]): never {
  throw new BadRequestException({
    message: erreurs[0],
    erreurs,
    statusCode: 400,
  });
}

/** Champs qu'on ne change plus une fois l'arrivée saisie. */
const FIGES_APRES_ARRIVEE = [
  'statut',
  'date',
  'heure',
  'hippodromeId',
  'numero',
] as const;

@Injectable()
export class AdminCoursesService {
  constructor(private readonly prisma: PrismaService) {}

  async referentiels() {
    const [hippodromes, chevaux, jockeys] = await Promise.all([
      this.prisma.racecourse.findMany({ orderBy: { name: 'asc' } }),
      this.prisma.horse.findMany({
        where: { isActive: true },
        orderBy: { name: 'asc' },
        select: { id: true, name: true, registrationNumber: true },
      }),
      this.prisma.jockey.findMany({
        where: { isActive: true },
        orderBy: [
          { lastName: 'asc' },
          { firstName: 'asc' },
          { licenseNumber: 'asc' },
        ],
      }),
    ]);
    return {
      hippodromes: hippodromes.map((h) => ({ id: h.id, nom: h.name })),
      chevaux: chevaux.map((c) => ({
        id: c.id,
        nom: c.name,
        immatriculation: c.registrationNumber,
      })),
      jockeys: jockeys.map((j) => ({
        id: j.id,
        nom: nomPersonne(j) ?? `Licence ${j.licenseNumber}`,
        licence: j.licenseNumber,
      })),
    };
  }

  async liste() {
    const courses = await this.prisma.race.findMany({
      orderBy: [{ raceDate: 'desc' }, { raceTime: 'desc' }],
      take: 200,
      include: {
        racecourse: { select: { name: true } },
        _count: { select: { raceEntries: true, raceResults: true } },
      },
    });
    return courses.map((c) => ({
      id: c.id,
      nom: c.name,
      numero: c.raceNumber,
      date: versJour(c.raceDate),
      heure: versHeure(c.raceTime),
      hippodrome: c.racecourse.name,
      statut: c.status,
      partants: c._count.raceEntries,
      arriveeSaisie: c._count.raceResults > 0,
    }));
  }

  async detail(id: string) {
    const c = await this.prisma.race.findUnique({
      where: { id },
      include: {
        racecourse: { select: { id: true, name: true } },
        raceEntries: {
          orderBy: { clothNumber: 'asc' },
          include: { horse: { select: { name: true } } },
        },
        raceResults: {
          orderBy: [{ disqualified: 'asc' }, { position: 'asc' }],
        },
        revisionsArrivee: {
          orderBy: { createdAt: 'desc' },
          include: {
            user: { select: { firstName: true, lastName: true, email: true } },
          },
        },
      },
    });
    if (!c) throw new NotFoundException('Course introuvable');
    return {
      id: c.id,
      nom: c.name,
      numero: c.raceNumber,
      date: versJour(c.raceDate),
      heure: versHeure(c.raceTime),
      hippodromeId: c.racecourse.id,
      hippodrome: c.racecourse.name,
      distanceMetres: c.distanceMeters,
      type: c.raceType,
      categorie: c.category,
      conditions: c.conditions,
      terrain: c.terrainState,
      allocationDinars: nombre(c.prizeMoney),
      partantsMax: c.maxRunners,
      statut: c.status,
      depart: dateHeureCourse(c.raceDate, c.raceTime).toISOString(),
      partants: c.raceEntries.map((e) => ({
        chevalId: e.horseId,
        cheval: e.horse.name,
        jockeyId: e.jockeyId,
        numero: e.clothNumber,
        corde: e.drawPosition,
        poidsKg: nombre(e.weightCarriedKg),
        nonPartant: e.scratched,
        motifNonPartant: e.scratchedReason,
      })),
      arrivee: c.raceResults.map((r) => ({
        chevalId: r.horseId,
        place: r.position,
        disqualifie: r.disqualified,
        motifDisqualification: r.disqualificationReason,
        tempsSecondes: nombre(r.timeSeconds),
        longueurs: nombre(r.lengthsBehind),
      })),
      historique: c.revisionsArrivee.map((r) => ({
        date: r.createdAt.toISOString(),
        auteur: r.user
          ? (nomPersonne(r.user) ?? r.user.email)
          : 'Compte supprimé',
        motif: r.reason,
        correction: r.reason != null,
      })),
    };
  }

  async creer(saisie: CourseSaisie) {
    await this.hippodromeExiste(saisie.hippodromeId);
    try {
      const c = await this.prisma.race.create({
        data: { ...this.versColonnes(saisie), status: 'scheduled' },
      });
      return { id: c.id };
    } catch (e) {
      this.conflitNumero(e);
    }
  }

  async modifier(id: string, saisie: CourseModification) {
    return this.prisma.$transaction(async (tx) => {
      const c = await this.verrouiller(tx, id);
      if (c.status === 'completed') {
        const figes = FIGES_APRES_ARRIVEE.filter(
          (k) => saisie[k] !== undefined,
        );
        if (figes.length)
          refus([
            'Arrivée déjà saisie : le statut, la date, l’heure, l’hippodrome et le numéro ne changent plus.',
          ]);
      }
      if (saisie.hippodromeId)
        await this.hippodromeExiste(saisie.hippodromeId, tx);
      const data: Prisma.RaceUncheckedUpdateInput = {
        ...this.versColonnes(saisie),
        ...(saisie.statut ? { status: saisie.statut } : {}),
      };
      try {
        await tx.race.update({ where: { id }, data });
      } catch (e) {
        this.conflitNumero(e);
      }
      return { id };
    });
  }

  async enregistrerPartants(id: string, saisie: Partants) {
    return this.prisma.$transaction(async (tx) => {
      const c = await this.verrouiller(tx, id);
      if (c.status === 'completed')
        refus(['Arrivée déjà saisie : les partants ne changent plus.']);
      if (c.status === 'cancelled')
        refus(['Course annulée : rétablissez-la d’abord.']);
      const erreurs = verifierPartants(saisie.partants, c.maxRunners);
      const chevaux = await tx.horse.findMany({
        where: { id: { in: saisie.partants.map((p) => p.chevalId) } },
        select: { id: true, ownerId: true, trainerId: true },
      });
      if (
        chevaux.length !== new Set(saisie.partants.map((p) => p.chevalId)).size
      )
        erreurs.push('Un cheval saisi n’existe pas.');
      const jockeysSaisis = [
        ...new Set(
          saisie.partants
            .map((p) => p.jockeyId)
            .filter((j): j is string => !!j),
        ),
      ];
      const jockeys = await tx.jockey.count({
        where: { id: { in: jockeysSaisis } },
      });
      if (jockeys !== jockeysSaisis.length)
        erreurs.push('Un jockey saisi n’existe pas.');
      if (erreurs.length) refus(erreurs);

      const parCheval = new Map(chevaux.map((h) => [h.id, h]));
      await tx.raceEntry.deleteMany({
        where: {
          raceId: id,
          horseId: { notIn: saisie.partants.map((p) => p.chevalId) },
        },
      });
      for (const p of saisie.partants) {
        const cheval = parCheval.get(p.chevalId);
        const data = {
          jockeyId: p.jockeyId ?? null,
          clothNumber: p.numero,
          drawPosition: p.corde ?? null,
          weightCarriedKg: p.poidsKg ?? null,
          scratched: p.nonPartant,
          scratchedReason: p.nonPartant ? (p.motifNonPartant ?? null) : null,
          ownerId: cheval?.ownerId ?? null,
          trainerId: cheval?.trainerId ?? null,
        };
        await tx.raceEntry.upsert({
          where: { raceId_horseId: { raceId: id, horseId: p.chevalId } },
          create: { raceId: id, horseId: p.chevalId, ...data },
          update: data,
        });
      }
      return { id, partants: saisie.partants.length };
    });
  }

  async enregistrerArrivee(
    id: string,
    saisie: Arrivee,
    auteurId: string,
    maintenant = new Date(),
  ) {
    return this.prisma.$transaction(async (tx) => {
      const c = await this.verrouiller(tx, id);
      if (c.status === 'cancelled') refus(['Course annulée : pas d’arrivée.']);
      if (dateHeureCourse(c.raceDate, c.raceTime) > maintenant)
        refus(['La course n’a pas encore eu lieu.']);
      const dejaSaisie =
        (await tx.raceResult.count({ where: { raceId: id } })) > 0;
      if (dejaSaisie && (saisie.motif ?? '').length < 5)
        refus([
          'Correction d’une arrivée déjà enregistrée : le motif est obligatoire (5 caractères au moins).',
        ]);

      const partants = await tx.raceEntry.findMany({
        where: { raceId: id },
        select: {
          horseId: true,
          jockeyId: true,
          scratched: true,
          weightCarriedKg: true,
        },
      });
      const erreurs = verifierArrivee(
        saisie.arrivee,
        partants.map((p) => ({ chevalId: p.horseId, nonPartant: p.scratched })),
      );
      if (erreurs.length) refus(erreurs);

      const parCheval = new Map(partants.map((p) => [p.horseId, p]));
      await tx.raceResult.deleteMany({ where: { raceId: id } });
      await tx.raceResult.createMany({
        data: saisie.arrivee.map((l) => ({
          raceId: id,
          horseId: l.chevalId,
          jockeyId: parCheval.get(l.chevalId)?.jockeyId ?? null,
          position: l.place,
          disqualified: l.disqualifie,
          disqualificationReason: l.disqualifie
            ? (l.motifDisqualification ?? null)
            : null,
          timeSeconds: l.tempsSecondes ?? null,
          lengthsBehind: l.longueurs ?? null,
          weightCarriedKg: parCheval.get(l.chevalId)?.weightCarriedKg ?? null,
        })),
      });
      await tx.race.update({ where: { id }, data: { status: 'completed' } });
      await tx.raceResultRevision.create({
        data: {
          raceId: id,
          userId: auteurId,
          reason: dejaSaisie ? saisie.motif : null,
          results: saisie.arrivee as unknown as Prisma.InputJsonValue,
        },
      });
      return { id, correction: dejaSaisie };
    });
  }

  /** Verrouille la course jusqu'à la fin de la transaction : deux saisies simultanées passent l'une après l'autre. */
  private async verrouiller(tx: Tx, id: string) {
    const lignes = await tx.$queryRaw<{ id: string }[]>`
      SELECT id FROM races WHERE id = ${id} FOR UPDATE`;
    if (!lignes.length) throw new NotFoundException('Course introuvable');
    return tx.race.findUniqueOrThrow({ where: { id } });
  }

  private async hippodromeExiste(id: string, client: Tx = this.prisma) {
    if (!(await client.racecourse.count({ where: { id } })))
      refus(['Hippodrome inconnu.']);
  }

  private conflitNumero(e: unknown): never {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002')
      throw new ConflictException({
        message:
          'Une course porte déjà ce numéro, ce jour-là, sur cet hippodrome.',
        erreurs: [
          'Une course porte déjà ce numéro, ce jour-là, sur cet hippodrome.',
        ],
        statusCode: 409,
      });
    throw e;
  }

  private versColonnes(s: Partial<CourseSaisie>) {
    const def = <T>(v: T | undefined) => v !== undefined;
    return {
      ...(def(s.hippodromeId) && { racecourseId: s.hippodromeId }),
      ...(def(s.numero) && { raceNumber: s.numero }),
      ...(def(s.nom) && { name: s.nom }),
      ...(def(s.distanceMetres) && { distanceMeters: s.distanceMetres }),
      ...(def(s.type) && { raceType: s.type }),
      ...(def(s.categorie) && { category: s.categorie }),
      ...(def(s.conditions) && { conditions: s.conditions }),
      ...(def(s.terrain) && { terrainState: s.terrain }),
      ...(def(s.allocationDinars) && { prizeMoney: s.allocationDinars }),
      ...(def(s.partantsMax) && { maxRunners: s.partantsMax }),
      ...(s.date && { raceDate: new Date(`${s.date}T00:00:00Z`) }),
      ...(s.heure && { raceTime: new Date(`1970-01-01T${s.heure}:00Z`) }),
    } as Prisma.RaceUncheckedCreateInput;
  }
}
