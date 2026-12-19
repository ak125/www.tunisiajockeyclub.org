import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { randomInt } from 'node:crypto';
import { hash } from 'bcryptjs';
import { z } from 'zod';
import { COUT_BCRYPT } from '../auth/auth.service';
import { normaliserRole, type Role } from '../auth/roles';
import { PrismaService } from '../prisma/prisma.service';
import {
  CreationCompteSchema,
  ModificationCompteSchema,
} from './comptes.schemas';

type Tx = Prisma.TransactionClient;

/** Verrou transactionnel PostgreSQL des modifications de comptes. */
const VERROU_COMPTES = 724_310_001;

function refus(erreurs: string[]): never {
  throw new BadRequestException({
    message: erreurs[0],
    erreurs,
    statusCode: 400,
  });
}

function valider<T extends z.ZodType>(schema: T, corps: unknown): z.output<T> {
  const r = schema.safeParse(corps);
  if (!r.success) refus(r.error.issues.map((i) => i.message));
  return r.data;
}

// Sans caractères ambigus (0/O, 1/l/I) : le mot de passe est recopié à la main.
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';

/** Mot de passe provisoire : 4 groupes de 4 caractères (environ 93 bits). */
export function motDePasseProvisoire(): string {
  const groupes: string[] = [];
  for (let g = 0; g < 4; g++) {
    let groupe = '';
    for (let i = 0; i < 4; i++) groupe += ALPHABET[randomInt(ALPHABET.length)];
    groupes.push(groupe);
  }
  return groupes.join('-');
}

const LIGNE = {
  id: true,
  email: true,
  firstName: true,
  lastName: true,
  role: true,
  isActive: true,
  mustChangePassword: true,
  createdAt: true,
} as const;

type LigneBrute = Prisma.UserGetPayload<{ select: typeof LIGNE }>;

const versLigne = (u: LigneBrute) => ({
  id: u.id,
  email: u.email,
  prenom: u.firstName,
  nom: u.lastName,
  role: normaliserRole(u.role),
  actif: u.isActive,
  motDePasseProvisoire: u.mustChangePassword,
  creeLe: u.createdAt.toISOString(),
});

/**
 * Comptes de connexion (administrateurs seulement). Pas de suppression : un
 * compte cité par l'historique (arrivées, actions) reste ; on le désactive.
 * Sans service d'e-mail, un compte reçoit un mot de passe provisoire, montré
 * une seule fois à l'administrateur et à changer à la première connexion.
 * Garde-fous : un administrateur ne retire ni son propre rôle ni son propre
 * accès, et il reste toujours au moins un administrateur actif.
 */
@Injectable()
export class ComptesService {
  constructor(private readonly prisma: PrismaService) {}

  async liste() {
    const comptes = await this.prisma.user.findMany({
      select: LIGNE,
      orderBy: [{ lastName: 'asc' }, { email: 'asc' }],
      take: 1000,
    });
    return comptes.map(versLigne);
  }

  async fiche(id: string) {
    const compte = await this.prisma.user.findUnique({
      where: { id },
      select: {
        ...LIGNE,
        evenementsCompte: {
          orderBy: { createdAt: 'desc' },
          take: 50,
          select: {
            action: true,
            details: true,
            createdAt: true,
            actor: { select: { email: true } },
          },
        },
      },
    });
    if (!compte) throw new NotFoundException('Compte introuvable');
    const { evenementsCompte, ...ligne } = compte;
    return {
      ...versLigne(ligne),
      historique: evenementsCompte.map((e) => ({
        action: e.action,
        details: e.details,
        le: e.createdAt.toISOString(),
        par: e.actor?.email ?? null,
      })),
    };
  }

  async creer(auteurId: string, corps: unknown) {
    const saisie = valider(CreationCompteSchema, corps);
    const provisoire = motDePasseProvisoire();
    const password = await hash(provisoire, COUT_BCRYPT);
    try {
      const compte = await this.prisma.$transaction(async (tx) => {
        const c = await tx.user.create({
          data: {
            email: saisie.email,
            firstName: saisie.prenom ?? null,
            lastName: saisie.nom ?? null,
            role: saisie.role,
            password,
            mustChangePassword: true,
          },
          select: { id: true },
        });
        await tx.accountEvent.create({
          data: {
            userId: c.id,
            actorId: auteurId,
            action: 'creation',
            details: { role: saisie.role },
          },
        });
        return c;
      });
      return { id: compte.id, motDePasseProvisoire: provisoire };
    } catch (e) {
      if (
        e instanceof Prisma.PrismaClientKnownRequestError &&
        e.code === 'P2002'
      ) {
        const message = 'Un compte utilise déjà cet e-mail.';
        throw new ConflictException({
          message,
          erreurs: [message],
          statusCode: 409,
        });
      }
      throw e;
    }
  }

  async modifier(auteurId: string, id: string, corps: unknown) {
    const saisie = valider(ModificationCompteSchema, corps);
    await this.prisma.$transaction(async (tx) => {
      // Les modifications de comptes passent une par une : la règle « au
      // moins un administrateur actif » ne peut pas être contournée par deux
      // retraits simultanés, et l'ordre de verrouillage est toujours le même.
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(${VERROU_COMPTES})`;
      const actuel = await this.verrouiller(tx, id);
      const role = saisie.role ?? actuel.role;
      const actif = saisie.actif ?? actuel.actif;
      if (id === auteurId && (role !== actuel.role || !actif))
        refus([
          'Vous ne pouvez pas retirer votre propre rôle ni désactiver votre compte.',
        ]);
      if (
        actuel.role === 'admin' &&
        actuel.actif &&
        (role !== 'admin' || !actif)
      )
        await this.garderUnAdministrateur(tx, id);

      await tx.user.update({
        where: { id },
        data: {
          ...(saisie.prenom !== undefined && { firstName: saisie.prenom }),
          ...(saisie.nom !== undefined && { lastName: saisie.nom }),
          role,
          isActive: actif,
        },
      });
      const evenements: Prisma.AccountEventCreateManyInput[] = [];
      if (role !== actuel.role)
        evenements.push({
          userId: id,
          actorId: auteurId,
          action: 'role',
          details: { avant: actuel.role, apres: role },
        });
      if (actif !== actuel.actif)
        evenements.push({
          userId: id,
          actorId: auteurId,
          action: actif ? 'activation' : 'desactivation',
        });
      if (saisie.prenom !== undefined || saisie.nom !== undefined)
        if (
          (saisie.prenom !== undefined && saisie.prenom !== actuel.prenom) ||
          (saisie.nom !== undefined && saisie.nom !== actuel.nom)
        )
          evenements.push({
            userId: id,
            actorId: auteurId,
            action: 'identite',
          });
      if (evenements.length)
        await tx.accountEvent.createMany({ data: evenements });
    });
    return { id };
  }

  /**
   * Nouveau mot de passe provisoire : les sessions du compte sont fermées.
   * Pas sur son propre compte (on change alors son mot de passe soi-même).
   */
  async reinitialiser(auteurId: string, id: string) {
    if (id === auteurId)
      refus([
        'Pour votre propre compte, changez votre mot de passe depuis Mon espace.',
      ]);
    const provisoire = motDePasseProvisoire();
    const password = await hash(provisoire, COUT_BCRYPT);
    await this.prisma.$transaction(async (tx) => {
      await this.verrouiller(tx, id);
      await tx.user.update({
        where: { id },
        data: {
          password,
          mustChangePassword: true,
          passwordChangedAt: new Date(),
        },
      });
      await tx.accountEvent.create({
        data: { userId: id, actorId: auteurId, action: 'reinitialisation' },
      });
    });
    return { id, motDePasseProvisoire: provisoire };
  }

  /** Ligne du compte, verrouillée jusqu'à la fin de la transaction. */
  private async verrouiller(tx: Tx, id: string) {
    const lignes = await tx.$queryRaw<
      {
        role: string;
        is_active: boolean;
        first_name: string | null;
        last_name: string | null;
      }[]
    >`SELECT role, is_active, first_name, last_name FROM users WHERE id = ${id} FOR UPDATE`;
    const l = lignes[0];
    if (!l) throw new NotFoundException('Compte introuvable');
    return {
      role: normaliserRole(l.role) as Role,
      actif: l.is_active,
      prenom: l.first_name,
      nom: l.last_name,
    };
  }

  /** Refuse de retirer le dernier administrateur actif (sous VERROU_COMPTES). */
  private async garderUnAdministrateur(tx: Tx, sauf: string) {
    const autres = await tx.$queryRaw<{ n: number }[]>`
      SELECT count(*)::int AS n FROM users
      WHERE lower(role) IN ('admin', 'super_admin') AND is_active AND id <> ${sauf}`;
    if (!autres[0]?.n)
      refus(['Il doit rester au moins un administrateur actif.']);
  }
}
