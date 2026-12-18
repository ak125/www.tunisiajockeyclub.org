import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

export interface StatistiquesRatings {
  /** Moyenne des ratings publiés, null si aucun cheval n'a de rating. */
  averageRating: number | null;
  topRated: { id: string; name: string; rating: number }[];
  totalHorsesRated: number;
  ratingDistribution: Record<
    '90+' | '80-89' | '70-79' | '60-69' | '<60',
    number
  >;
}

/**
 * Statistiques calculées uniquement à partir des ratings enregistrés
 * (`horses.current_rating`). Aucune valeur inventée : sans données, la
 * moyenne est null et les listes sont vides.
 */
@Injectable()
export class RatingService {
  constructor(private readonly prisma: PrismaService) {}

  async getRatingStatistics(): Promise<StatistiquesRatings> {
    const chevaux = await this.prisma.horse.findMany({
      where: { currentRating: { not: null }, isActive: true },
      select: { id: true, name: true, currentRating: true },
      orderBy: { currentRating: 'desc' },
    });
    const notes = chevaux.map((c) => ({
      id: c.id,
      name: c.name,
      rating: Number(c.currentRating),
    }));

    const distribution = {
      '90+': 0,
      '80-89': 0,
      '70-79': 0,
      '60-69': 0,
      '<60': 0,
    };
    for (const { rating } of notes) {
      if (rating >= 90) distribution['90+']++;
      else if (rating >= 80) distribution['80-89']++;
      else if (rating >= 70) distribution['70-79']++;
      else if (rating >= 60) distribution['60-69']++;
      else distribution['<60']++;
    }

    const somme = notes.reduce((t, n) => t + n.rating, 0);
    return {
      averageRating: notes.length
        ? Math.round((somme / notes.length) * 10) / 10
        : null,
      topRated: notes.slice(0, 5),
      totalHorsesRated: notes.length,
      ratingDistribution: distribution,
    };
  }
}
