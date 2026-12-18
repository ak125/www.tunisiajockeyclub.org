import { Controller, Get } from '@nestjs/common';
import { Public } from '../auth/global-auth.guard';
import { PrismaService } from '../prisma/prisma.service';

function ageEnAnnees(naissance: Date, maintenant = new Date()): number {
  let age = maintenant.getFullYear() - naissance.getFullYear();
  const anniversairePasse =
    maintenant.getMonth() > naissance.getMonth() ||
    (maintenant.getMonth() === naissance.getMonth() &&
      maintenant.getDate() >= naissance.getDate());
  if (!anniversairePasse) age--;
  return age;
}

/** Liste publique des chevaux, lue dans la base. Une panne donne une erreur, jamais de faux chevaux. */
@Controller('horses')
@Public()
export class HorsesController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  async getHorses() {
    const chevaux = await this.prisma.horse.findMany({
      select: {
        id: true,
        name: true,
        breed: true,
        sex: true,
        color: true,
        registrationNumber: true,
        dateOfBirth: true,
        isActive: true,
        createdAt: true,
      },
      orderBy: { name: 'asc' },
      take: 200,
    });
    return {
      horses: chevaux.map((c) => ({
        ...c,
        age: ageEnAnnees(c.dateOfBirth),
        dateOfBirth: c.dateOfBirth.toISOString().slice(0, 10),
      })),
      total: chevaux.length,
    };
  }

  @Get('stats')
  async getHorsesStats() {
    const [totalHorses, activeHorses, ratedHorses] = await Promise.all([
      this.prisma.horse.count(),
      this.prisma.horse.count({ where: { isActive: true } }),
      this.prisma.horse.count({ where: { currentRating: { not: null } } }),
    ]);
    return { totalHorses, activeHorses, ratedHorses };
  }
}
