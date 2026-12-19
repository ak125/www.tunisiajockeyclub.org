import { Controller, Get, Header } from '@nestjs/common';
import { Public } from '../auth/global-auth.guard';
import { PrismaService } from '../prisma/prisma.service';

/** Plafond par catégorie : le plan du site reste sous la limite de 50 000 adresses. */
export const PLAFOND = 15_000;

const jour = (d: Date | null | undefined) =>
  d?.toISOString().slice(0, 10) ?? null;

/**
 * Pages publiques à indexer (plan du site) : identifiants et date de
 * dernière modification seulement. Courses annulées exclues.
 */
@Public()
@Controller('plan-du-site')
export class PlanDuSiteController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  @Header('Cache-Control', 'public, max-age=3600')
  async plan() {
    const [courses, chevaux, jockeys, entraineurs] = await Promise.all([
      this.prisma.race.findMany({
        where: { status: { notIn: ['cancelled', 'canceled'] } },
        select: { id: true, updatedAt: true },
        orderBy: { raceDate: 'desc' },
        take: PLAFOND,
      }),
      this.prisma.horse.findMany({
        select: { id: true, updatedAt: true },
        orderBy: { updatedAt: 'desc' },
        take: PLAFOND,
      }),
      this.prisma.jockey.findMany({
        select: { id: true },
        orderBy: { id: 'asc' },
        take: PLAFOND,
      }),
      this.prisma.trainer.findMany({
        select: { id: true },
        orderBy: { id: 'asc' },
        take: PLAFOND,
      }),
    ]);
    return {
      courses: courses.map((c) => ({ id: c.id, modifie: jour(c.updatedAt) })),
      chevaux: chevaux.map((c) => ({ id: c.id, modifie: jour(c.updatedAt) })),
      jockeys: jockeys.map((j) => ({ id: j.id, modifie: null })),
      entraineurs: entraineurs.map((e) => ({ id: e.id, modifie: null })),
    };
  }
}
