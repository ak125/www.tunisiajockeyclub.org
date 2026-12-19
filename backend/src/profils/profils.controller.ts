import {
  Controller,
  Get,
  NotFoundException,
  Param,
  ParseUUIDPipe,
} from '@nestjs/common';
import { Public } from '../auth/global-auth.guard';
import { PrismaService } from '../prisma/prisma.service';

/**
 * Fiches publiques : cheval, jockey, entraîneur.
 *
 * Données publiques seulement (nom, licence, palmarès). Les coordonnées
 * (e-mail, téléphone, adresse) ne sortent jamais d'ici.
 */

type Personne = { firstName: string | null; lastName: string | null } | null;

function nomComplet(p: Personne, repli: string): string {
  const nom = [p?.firstName, p?.lastName].filter(Boolean).join(' ').trim();
  return nom || repli;
}

const courseResumee = {
  select: { id: true, name: true, raceDate: true, prizeMoney: true },
} as const;

function resumerCourse(c: {
  id: string;
  name: string;
  raceDate: Date;
  prizeMoney: unknown;
}) {
  return {
    id: c.id,
    name: c.name,
    date: c.raceDate.toISOString().slice(0, 10),
    prize: c.prizeMoney == null ? 0 : Number(c.prizeMoney),
  };
}

const nomUtilisateur = { select: { firstName: true, lastName: true } } as const;

@Controller('profils')
@Public()
export class ProfilsController {
  constructor(private readonly prisma: PrismaService) {}

  @Get('chevaux/:id')
  async cheval(@Param('id', ParseUUIDPipe) id: string) {
    const c = await this.prisma.horse.findUnique({
      where: { id },
      select: {
        id: true,
        name: true,
        dateOfBirth: true,
        sex: true,
        color: true,
        sireName: true,
        damName: true,
        owner: { select: { id: true, stableName: true, user: nomUtilisateur } },
        trainer: { select: { id: true, user: nomUtilisateur } },
        raceEntries: {
          where: { scratched: false },
          select: { race: courseResumee },
          orderBy: { race: { raceDate: 'desc' } },
        },
      },
    });
    if (!c) throw new NotFoundException('Cheval introuvable');
    return {
      id: c.id,
      name: c.name,
      birth_date: c.dateOfBirth.toISOString().slice(0, 10),
      sex: c.sex ?? '',
      color: c.color ?? '',
      father: c.sireName ?? '',
      mother: c.damName ?? '',
      owner: c.owner
        ? {
            id: c.owner.id,
            full_name:
              c.owner.stableName || nomComplet(c.owner.user, 'Propriétaire'),
          }
        : undefined,
      trainer: c.trainer
        ? {
            id: c.trainer.id,
            full_name: nomComplet(c.trainer.user, 'Entraîneur'),
          }
        : undefined,
      inscriptions: c.raceEntries.map((e) => ({ race: resumerCourse(e.race) })),
    };
  }

  @Get('jockeys/:id')
  async jockey(@Param('id', ParseUUIDPipe) id: string) {
    const j = await this.prisma.jockey.findUnique({
      where: { id },
      select: {
        id: true,
        licenseNumber: true,
        user: nomUtilisateur,
        raceEntries: {
          where: { scratched: false },
          select: {
            race: courseResumee,
            horse: { select: { id: true, name: true } },
          },
          orderBy: { race: { raceDate: 'desc' } },
        },
      },
    });
    if (!j) throw new NotFoundException('Jockey introuvable');
    return {
      id: j.id,
      full_name: nomComplet(j.user, `Jockey ${j.licenseNumber}`),
      license_number: j.licenseNumber,
      jockey_inscriptions: j.raceEntries.map((e) => ({
        race: resumerCourse(e.race),
        horse: e.horse,
      })),
    };
  }

  @Get('entraineurs/:id')
  async entraineur(@Param('id', ParseUUIDPipe) id: string) {
    const t = await this.prisma.trainer.findUnique({
      where: { id },
      select: {
        id: true,
        licenseNumber: true,
        stableLocation: true,
        user: nomUtilisateur,
        horses: {
          select: { id: true, name: true, sex: true, color: true },
          orderBy: { name: 'asc' },
        },
      },
    });
    if (!t) throw new NotFoundException('Entraîneur introuvable');
    return {
      id: t.id,
      full_name: nomComplet(t.user, `Entraîneur ${t.licenseNumber}`),
      license_number: t.licenseNumber,
      stable_location: t.stableLocation,
      trained_horses: t.horses.map((h) => ({
        ...h,
        sex: h.sex ?? '',
        color: h.color ?? '',
      })),
    };
  }
}
