import { Controller, Get } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { RatingService } from '../rating/rating-simple.service';
import { Public } from '../auth/global-auth.guard';
import { TableauDeBordService } from './tableau-de-bord.service';
import { Roles } from '../auth/roles';

const MOIS = [
  'Jan',
  'Fév',
  'Mar',
  'Avr',
  'Mai',
  'Jun',
  'Jul',
  'Aoû',
  'Sep',
  'Oct',
  'Nov',
  'Déc',
];
const COULEURS = [
  '#f59e0b',
  '#3b82f6',
  '#10b981',
  '#8b5cf6',
  '#ef4444',
  '#64748b',
];
const NB_MOIS_GRAPHIQUE = 8;

function nomComplet(
  u: { firstName: string | null; lastName: string | null } | null,
) {
  return [u?.firstName, u?.lastName].filter(Boolean).join(' ').trim() || null;
}

/**
 * Tableaux de bord. Tout vient de PostgreSQL : aucune donnée de repli.
 * Si la base ne répond pas, l'erreur remonte (500) au lieu d'afficher de faux chiffres.
 */
@Controller('dashboard')
@Public()
export class DashboardController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ratingService: RatingService,
    private readonly tableauDeBord: TableauDeBordService,
  ) {}

  /** Résumé du tableau de bord d'administration. */
  @Roles('admin')
  @Get('resume-admin')
  async getResumeAdmin() {
    return this.tableauDeBord.resume();
  }

  /** Vue de suivi pour le personnel (contient des e-mails : opérateurs et admins). */
  @Roles('operator', 'admin')
  @Get('data')
  async getDashboardData() {
    const debut = Date.now();
    const depuis = new Date();
    depuis.setUTCDate(1);
    depuis.setUTCHours(0, 0, 0, 0);
    depuis.setUTCMonth(depuis.getUTCMonth() - (NB_MOIS_GRAPHIQUE - 1));

    const [
      recentHorses,
      recentUsers,
      upcomingRaces,
      jockeys,
      totals,
      coursesPeriode,
      races,
    ] = await Promise.all([
      this.prisma.horse.findMany({
        select: {
          id: true,
          name: true,
          sex: true,
          color: true,
          dateOfBirth: true,
        },
        orderBy: { createdAt: 'desc' },
        take: 10,
      }),
      this.prisma.user.findMany({
        select: { id: true, firstName: true, lastName: true, email: true },
        orderBy: { createdAt: 'desc' },
        take: 10,
      }),
      this.prisma.race.findMany({
        where: {
          raceDate: { gte: new Date(new Date().toISOString().slice(0, 10)) },
        },
        select: { id: true, name: true, raceDate: true, prizeMoney: true },
        orderBy: { raceDate: 'asc' },
        take: 5,
      }),
      this.prisma.jockey.findMany({
        select: {
          id: true,
          licenseNumber: true,
          wins: true,
          firstName: true,
          lastName: true,
          user: { select: { email: true } },
        },
        orderBy: { wins: 'desc' },
        take: 5,
      }),
      Promise.all([
        this.prisma.horse.count(),
        this.prisma.user.count(),
        this.prisma.race.count(),
        this.prisma.jockey.count(),
        this.prisma.owner.count(),
        this.prisma.trainer.count(),
        this.prisma.raceEntry.count(),
        this.prisma.raceResult.count(),
      ]),
      this.prisma.race.findMany({
        where: { raceDate: { gte: depuis } },
        select: {
          raceDate: true,
          _count: { select: { raceEntries: true, raceResults: true } },
        },
      }),
      this.prisma.horse.groupBy({ by: ['breed'], _count: { _all: true } }),
    ]);
    const [
      totalHorses,
      totalUsers,
      totalRaces,
      totalJockeys,
      totalOwners,
      totalTrainers,
      totalInscriptions,
      totalResults,
    ] = totals;

    // Activité réelle par mois : courses, courses avec arrivée, partants.
    const parMois = new Map<
      string,
      { races: number; wins: number; participation: number }
    >();
    for (let i = 0; i < NB_MOIS_GRAPHIQUE; i++) {
      const d = new Date(depuis);
      d.setUTCMonth(depuis.getUTCMonth() + i);
      parMois.set(`${d.getUTCFullYear()}-${d.getUTCMonth()}`, {
        races: 0,
        wins: 0,
        participation: 0,
      });
    }
    for (const c of coursesPeriode) {
      const cle = `${c.raceDate.getUTCFullYear()}-${c.raceDate.getUTCMonth()}`;
      const m = parMois.get(cle);
      if (!m) continue;
      m.races++;
      if (c._count.raceResults > 0) m.wins++;
      m.participation += c._count.raceEntries;
    }
    const performanceChart = [...parMois.entries()].map(([cle, v]) => ({
      month: MOIS[Number(cle.split('-')[1])] ?? '',
      ...v,
    }));

    const distributionData = races
      .sort((a, b) => b._count._all - a._count._all)
      .map((r, i) => ({
        category: r.breed || 'Non renseignée',
        value: r._count._all,
        color: COULEURS[i % COULEURS.length] ?? '#64748b',
      }));

    return {
      overview: {
        totalHorses,
        totalUsers,
        totalRaces,
        totalJockeys,
        totalOwners,
        totalTrainers,
        totalInscriptions,
        totalResults,
      },
      recentHorses,
      recentUsers,
      topJockeys: jockeys.map((j) => ({
        id: j.id,
        full_name: nomComplet(j) ?? `Jockey ${j.licenseNumber}`,
        email: j.user?.email ?? null,
        wins: j.wins,
      })),
      upcomingRaces: upcomingRaces.map((r) => ({
        id: r.id,
        name: r.name,
        date: r.raceDate.toISOString().slice(0, 10),
        prize: r.prizeMoney == null ? 0 : Number(r.prizeMoney),
      })),
      // Légende : races = courses du mois, wins = courses avec arrivée saisie,
      // participation = partants engagés.
      performanceChart,
      distributionData,
      meta: {
        source: 'postgresql',
        performance: { duration: Date.now() - debut },
        timestamp: new Date().toISOString(),
      },
    };
  }

  /** Compteurs publics agrégés. */
  @Get('stats')
  async getStats() {
    const [totalHorses, totalUsers, totalRaces, totalInscriptions] =
      await Promise.all([
        this.prisma.horse.count(),
        this.prisma.user.count(),
        this.prisma.race.count(),
        this.prisma.raceEntry.count(),
      ]);
    return {
      totalHorses,
      totalUsers,
      totalRaces,
      totalInscriptions,
      timestamp: new Date().toISOString(),
      source: 'postgresql',
    };
  }

  /** Synthèse des ratings enregistrés : non validés par le club, donc non publics. */
  @Roles('operator', 'admin')
  @Get('ratings')
  async getRatingData() {
    const statistics = await this.ratingService.getRatingStatistics();
    return {
      statistics,
      topHorses: statistics.topRated,
      distribution: Object.entries(statistics.ratingDistribution)
        .filter(([, count]) => count > 0)
        .map(([label, count], i) => ({
          label,
          count,
          color: COULEURS[i % COULEURS.length],
        })),
      averageRating: statistics.averageRating,
      totalRatedHorses: statistics.totalHorsesRated,
      meta: { source: 'postgresql', timestamp: new Date().toISOString() },
    };
  }
}
