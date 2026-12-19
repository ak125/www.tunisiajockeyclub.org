import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

const STATUTS_TERMINES = ['finished', 'completed'];
const COULEURS = ['#0088FE', '#00C49F', '#FFBB28', '#FF8042', '#8884D8'];

/**
 * Résumé du tableau de bord d'administration, lu dans PostgreSQL.
 * Remplace les requêtes que le frontend envoyait à Supabase (projet supprimé).
 */
@Injectable()
export class TableauDeBordService {
  constructor(private readonly prisma: PrismaService) {}

  async resume(maintenant = new Date()) {
    const debutMois = new Date(
      Date.UTC(maintenant.getUTCFullYear(), maintenant.getUTCMonth(), 1),
    );
    const ilYa6Mois = new Date(
      Date.UTC(maintenant.getUTCFullYear(), maintenant.getUTCMonth() - 6, 1),
    );

    const [
      totalCourses,
      totalChevaux,
      totalJockeys,
      totalUtilisateurs,
      coursesThisMonth,
      coursesCompleted,
      coursesScheduled,
      coursesRecentes6Mois,
      chevaux,
      types,
      dernieres,
    ] = await this.prisma.$transaction([
      this.prisma.race.count(),
      this.prisma.horse.count(),
      this.prisma.jockey.count(),
      this.prisma.user.count(),
      this.prisma.race.count({ where: { raceDate: { gte: debutMois } } }),
      this.prisma.race.count({ where: { status: { in: STATUTS_TERMINES } } }),
      this.prisma.race.count({ where: { status: 'scheduled' } }),
      this.prisma.race.findMany({
        where: { raceDate: { gte: ilYa6Mois } },
        select: { raceDate: true, _count: { select: { raceEntries: true } } },
        orderBy: { raceDate: 'asc' },
      }),
      this.prisma.horse.findMany({
        select: {
          name: true,
          _count: { select: { raceEntries: true } },
          raceResults: {
            where: { position: 1, disqualified: false },
            select: { id: true },
          },
        },
        orderBy: { raceEntries: { _count: 'desc' } },
        take: 10,
      }),
      this.prisma.race.groupBy({
        by: ['raceType'],
        where: { raceType: { not: null } },
        _count: { _all: true },
        orderBy: { raceType: 'asc' },
      }),
      this.prisma.race.findMany({
        select: {
          id: true,
          name: true,
          raceDate: true,
          raceTime: true,
          status: true,
          racecourse: { select: { name: true } },
          _count: { select: { raceEntries: true } },
        },
        orderBy: [{ raceDate: 'desc' }, { raceTime: 'desc' }],
        take: 5,
      }),
    ]);

    const parMois = new Map<
      string,
      { courses: number; participants: number }
    >();
    for (const c of coursesRecentes6Mois) {
      const mois = c.raceDate.toLocaleDateString('fr-FR', {
        month: 'short',
        year: 'numeric',
        timeZone: 'UTC',
      });
      const m = parMois.get(mois) ?? { courses: 0, participants: 0 };
      m.courses += 1;
      m.participants += c._count.raceEntries;
      parMois.set(mois, m);
    }

    return {
      stats: {
        totalCourses,
        totalChevaux,
        totalJockeys,
        totalUtilisateurs,
        coursesThisMonth,
        coursesCompleted,
        coursesScheduled,
      },
      monthlyData: [...parMois].map(([mois, m]) => ({ mois, ...m })),
      horsePerformance: chevaux
        .map((h) => {
          const courses = h._count.raceEntries;
          const victoires = h.raceResults.length;
          return {
            nom: h.name,
            victoires,
            courses,
            winRate: courses > 0 ? (victoires / courses) * 100 : 0,
          };
        })
        .sort((a, b) => b.winRate - a.winRate),
      raceTypes: types.map((t, i) => ({
        name: t.raceType ?? 'Autre',
        value: (t._count as { _all: number })._all,
        color: COULEURS[i % COULEURS.length]!,
      })),
      recentRaces: dernieres.map((r) => ({
        id: r.id,
        name: r.name,
        date: r.raceDate.toISOString().slice(0, 10),
        time: r.raceTime.toISOString().slice(11, 16),
        status: r.status,
        racecourse: r.racecourse.name,
        participants: r._count.raceEntries,
      })),
    };
  }
}
