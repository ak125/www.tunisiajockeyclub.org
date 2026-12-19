import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import {
  CourseData,
  CourseStats,
  PaginatedCoursesResponse,
  CourseDetails,
  ChiffresAccueil,
} from './courses.interfaces';

/**
 * Date et heure de départ d'une course. La base garde une date (`date`) et
 * une heure (`time`) sans fuseau, que Prisma rend comme des instants UTC :
 * on recompose l'heure locale tunisienne (UTC+1, sans heure d'été).
 * L'ancienne concaténation produisait une date invalide (`null` en JSON).
 */
export function dateHeureCourse(jour: Date, heure: Date): Date {
  const j = jour.toISOString().slice(0, 10);
  const h = heure.toISOString().slice(11, 19);
  return new Date(`${j}T${h}+01:00`);
}

/** Jour civil à Tunis (AAAA-MM-JJ), quel que soit le fuseau du serveur. */
export function jourTunis(instant: Date): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Africa/Tunis',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(instant);
}

@Injectable()
export class CoursesService {
  constructor(private readonly prisma: PrismaService) {}

  // Utilisation des données réelles depuis PostgreSQL (Prisma)
  async getUpcomingCourses(limit = 10): Promise<CourseData[]> {
    const upcomingRaces = await this.prisma.race.findMany({
      where: {
        raceDate: {
          // Dès aujourd'hui (jour de Tunis) : race_date n'a pas d'heure.
          gte: new Date(`${jourTunis(new Date())}T00:00:00.000Z`),
        },
        status: {
          in: ['scheduled', 'confirmed'],
        },
      },
      include: {
        racecourse: {
          select: {
            name: true,
            location: true,
          },
        },
        raceEntries: {
          select: {
            id: true,
            horse: {
              select: {
                id: true,
                name: true,
              },
            },
          },
          take: 5, // Limit to first 5 entries for performance
        },
      },
      orderBy: [{ raceDate: 'asc' }, { raceTime: 'asc' }],
      take: limit,
    });

    // Transform to match expected format
    return upcomingRaces.map((race) => ({
      id: race.id,
      name: race.name,
      date: dateHeureCourse(race.raceDate, race.raceTime),
      status: race.status,
      distance: race.distanceMeters,
      distanceMeters: race.distanceMeters,
      maxParticipants: race.maxRunners || 0,
      maxRunners: race.maxRunners || 0,
      prizeMoney: race.prizeMoney ? Number(race.prizeMoney) : null,
      racecourse: race.racecourse,
      participantCount: race.raceEntries.length,
      raceNumber: race.raceNumber,
      raceType: race.raceType,
      category: race.category,
    }));
  }

  async getRecentResults(limit = 10): Promise<CourseData[]> {
    const recentRaces = await this.prisma.race.findMany({
      where: {
        raceDate: {
          lt: new Date(), // Courses passées
        },
        status: {
          in: ['finished', 'completed'],
        },
      },
      include: {
        racecourse: {
          select: {
            name: true,
            location: true,
          },
        },
        raceEntries: { select: { id: true } },
        raceResults: {
          where: {
            position: 1, // Seulement le ou les gagnants (ex æquo possible)
            disqualified: false,
          },
          include: {
            horse: true,
            jockey: {
              include: {
                user: true,
              },
            },
          },
          take: 1,
        },
      },
      orderBy: [{ raceDate: 'desc' }, { raceTime: 'desc' }],
      take: limit,
    });

    // Transform to match expected format
    return recentRaces.map((race) => ({
      id: race.id,
      name: race.name,
      date: dateHeureCourse(race.raceDate, race.raceTime),
      status: race.status,
      distance: race.distanceMeters,
      distanceMeters: race.distanceMeters,
      maxParticipants: race.maxRunners || 0,
      maxRunners: race.maxRunners || 0,
      racecourse: race.racecourse,
      participantCount: race.raceEntries.length,
      winner: race.raceResults[0]
        ? {
            name: race.raceResults[0].horse.name,
            jockey: race.raceResults[0].jockey
              ? `${race.raceResults[0].jockey.user?.firstName || ''} ${race.raceResults[0].jockey.user?.lastName || ''}`.trim()
              : 'N/A',
          }
        : null,
      prizeMoney: race.prizeMoney ? Number(race.prizeMoney) : null,
      raceNumber: race.raceNumber,
      raceType: race.raceType,
      category: race.category,
    }));
  }

  async getAllCourses(
    page = 1,
    limit = 20,
    status?: string,
  ): Promise<PaginatedCoursesResponse> {
    // Construire les conditions de filtrage
    const whereConditions: any = {};
    if (status) {
      whereConditions.status = status;
    }

    const allRaces = await this.prisma.race.findMany({
      where: whereConditions,
      include: {
        racecourse: {
          select: {
            name: true,
            location: true,
          },
        },
        raceEntries: {
          select: {
            id: true,
          },
        },
        raceResults: {
          where: {
            position: 1, // Seulement le ou les gagnants (ex æquo possible)
            disqualified: false,
          },
          include: {
            horse: {
              select: {
                name: true,
              },
            },
            jockey: {
              include: {
                user: {
                  select: {
                    firstName: true,
                    lastName: true,
                  },
                },
              },
            },
          },
          take: 1,
        },
      },
      orderBy: [{ raceDate: 'desc' }, { raceTime: 'desc' }],
      skip: (page - 1) * limit,
      take: limit,
    });

    // Compter le total pour la pagination
    const totalCount = await this.prisma.race.count({
      where: whereConditions,
    });

    // Transformer les données
    const transformedRaces = allRaces.map((race) => ({
      id: race.id,
      name: race.name,
      date: dateHeureCourse(race.raceDate, race.raceTime),
      status: race.status,
      distance: race.distanceMeters,
      distanceMeters: race.distanceMeters,
      maxParticipants: race.maxRunners || 0,
      maxRunners: race.maxRunners || 0,
      prizeMoney: race.prizeMoney ? Number(race.prizeMoney) : null,
      racecourse: race.racecourse,
      participantCount: race.raceEntries.length,
      winner: race.raceResults[0]
        ? {
            name: race.raceResults[0].horse.name,
            jockey: race.raceResults[0].jockey
              ? `${race.raceResults[0].jockey.user?.firstName || ''} ${race.raceResults[0].jockey.user?.lastName || ''}`.trim()
              : 'N/A',
          }
        : null,
      raceNumber: race.raceNumber,
      raceType: race.raceType,
      category: race.category,
    }));

    return {
      courses: transformedRaces,
      totalItems: totalCount,
      currentPage: page,
      itemsPerPage: limit,
      totalPages: Math.ceil(totalCount / limit),
    };
  }

  async getChiffresAccueil(maintenant = new Date()): Promise<ChiffresAccueil> {
    const jour = jourTunis(maintenant);
    const annee = Number(jour.slice(0, 4));
    // race_date est une date sans fuseau : Prisma la compare à minuit UTC.
    const aujourdhui = new Date(`${jour}T00:00:00.000Z`);
    const actives = { notIn: ['cancelled', 'canceled'] };
    const [coursesDuJour, coursesAVenir, jockeysActifs, chevauxActifs, dot] =
      await Promise.all([
        this.prisma.race.count({
          where: { raceDate: aujourdhui, status: actives },
        }),
        this.prisma.race.count({
          where: { raceDate: { gte: aujourdhui }, status: actives },
        }),
        this.prisma.jockey.count({ where: { isActive: true } }),
        this.prisma.horse.count({ where: { isActive: true } }),
        this.prisma.race.aggregate({
          _sum: { prizeMoney: true },
          _count: { prizeMoney: true },
          where: {
            raceDate: {
              gte: new Date(`${annee}-01-01T00:00:00.000Z`),
              lt: new Date(`${annee + 1}-01-01T00:00:00.000Z`),
            },
            status: actives,
          },
        }),
      ]);
    return {
      jourTunis: jour,
      coursesDuJour,
      coursesAVenir,
      jockeysActifs,
      chevauxActifs,
      annee,
      dotationsAnnee:
        dot._count.prizeMoney > 0 ? Number(dot._sum.prizeMoney ?? 0) : null,
    };
  }

  async getCoursesStats(): Promise<CourseStats> {
    const today = new Date();
    const startOfDay = new Date(today);
    startOfDay.setHours(0, 0, 0, 0);
    const endOfDay = new Date(today);
    endOfDay.setHours(23, 59, 59, 999);

    // Compter les courses à venir
    const upcomingCount = await this.prisma.race.count({
      where: {
        raceDate: {
          gte: today,
        },
        status: {
          in: ['scheduled', 'confirmed'],
        },
      },
    });

    // Compter les courses terminées
    const completedCount = await this.prisma.race.count({
      where: {
        raceDate: {
          lt: today,
        },
        status: {
          in: ['finished', 'completed'],
        },
      },
    });

    // Compter les courses prévues aujourd'hui
    const todayCount = await this.prisma.race.count({
      where: {
        raceDate: {
          gte: startOfDay,
          lte: endOfDay,
        },
        status: {
          in: ['scheduled', 'confirmed'],
        },
      },
    });

    // Compter le total
    const totalCount = await this.prisma.race.count();

    return {
      totalCourses: totalCount,
      upcomingCourses: upcomingCount,
      completedCourses: completedCount,
      scheduledToday: todayCount,
    };
  }

  /**
   * Fiche d'une course. Renvoie null si la course n'existe pas.
   * Une erreur de base remonte telle quelle : jamais de données inventées.
   */
  async getCourseById(id: string | number): Promise<CourseDetails | null> {
    const raceId = typeof id === 'string' ? id : id.toString();

    const race = await this.prisma.race.findUnique({
      where: {
        id: raceId,
      },
      include: {
        racecourse: {
          select: {
            name: true,
            location: true,
          },
        },
        raceEntries: {
          include: {
            horse: {
              select: {
                id: true,
                name: true,
                dateOfBirth: true,
                currentRating: true,
              },
            },
            jockey: {
              select: {
                id: true,
                weightKg: true,
                user: {
                  select: {
                    firstName: true,
                    lastName: true,
                  },
                },
              },
            },
            trainer: {
              include: {
                user: {
                  select: {
                    firstName: true,
                    lastName: true,
                  },
                },
              },
            },
          },
          orderBy: {
            drawPosition: 'asc',
          },
        },
        raceResults: {
          include: {
            horse: {
              select: {
                id: true,
                name: true,
              },
            },
            jockey: {
              select: {
                id: true,
                user: {
                  select: {
                    firstName: true,
                    lastName: true,
                  },
                },
              },
            },
          },
          orderBy: {
            position: 'asc',
          },
        },
      },
    });

    if (!race) {
      return null;
    }

    // Calculer l'âge des chevaux
    const calculateAge = (birthDate: Date) => {
      const today = new Date();
      const birth = new Date(birthDate);
      let age = today.getFullYear() - birth.getFullYear();
      const monthDiff = today.getMonth() - birth.getMonth();
      if (
        monthDiff < 0 ||
        (monthDiff === 0 && today.getDate() < birth.getDate())
      ) {
        age--;
      }
      return age;
    };

    // Transformer les données pour correspondre au format attendu
    const transformedRace = {
      id: race.id,
      name: race.name,
      raceDate: race.raceDate,
      date: dateHeureCourse(race.raceDate, race.raceTime),
      status: race.status,
      distance: race.distanceMeters,
      distanceMeters: race.distanceMeters,
      maxParticipants: race.maxRunners,
      maxRunners: race.maxRunners,
      prizeMoney: race.prizeMoney ? Number(race.prizeMoney) : null,
      racecourse: race.racecourse,
      raceNumber: race.raceNumber,
      raceType: race.raceType,
      category: race.category,
      conditions: race.conditions,
      terrainState: race.terrainState,
      raceEntries: race.raceEntries.map((entry, index) => ({
        id: entry.id,
        clothNumber: entry.clothNumber || index + 1,
        drawPosition: entry.drawPosition || index + 1,
        startingPosition: entry.drawPosition || index + 1,
        weightCarriedKg: entry.weightCarriedKg
          ? Number(entry.weightCarriedKg)
          : null,
        odds: entry.odds ? Number(entry.odds) : null,
        horse: {
          id: entry.horse.id,
          name: entry.horse.name,
          age: calculateAge(entry.horse.dateOfBirth),
          weight: entry.weightCarriedKg ? Number(entry.weightCarriedKg) : 58,
          rating: entry.horse.currentRating
            ? Number(entry.horse.currentRating)
            : null,
          trainer: entry.trainer
            ? {
                name:
                  `${entry.trainer.user?.firstName || ''} ${entry.trainer.user?.lastName || ''}`.trim() ||
                  'N/A',
              }
            : { name: 'N/A' },
        },
        jockey: entry.jockey
          ? {
              id: entry.jockey.id,
              name:
                `${entry.jockey.user?.firstName || ''} ${entry.jockey.user?.lastName || ''}`.trim() ||
                'N/A',
              weight: entry.jockey.weightKg
                ? Number(entry.jockey.weightKg)
                : null,
            }
          : null,
      })),
      raceResults: race.raceResults.map((result) => ({
        position: result.position,
        horse: {
          id: result.horse.id,
          name: result.horse.name,
        },
        jockey: result.jockey
          ? {
              id: result.jockey.id,
              name:
                `${result.jockey.user?.firstName || ''} ${result.jockey.user?.lastName || ''}`.trim() ||
                'N/A',
            }
          : null,
        time: result.timeSeconds
          ? `${Math.floor(Number(result.timeSeconds) / 60)}:${(Number(result.timeSeconds) % 60).toFixed(1).padStart(4, '0')}`
          : null,
        lengthsBehind: result.lengthsBehind
          ? Number(result.lengthsBehind)
          : null,
        disqualified: result.disqualified,
      })),
    };

    return transformedRace;
  }
}
