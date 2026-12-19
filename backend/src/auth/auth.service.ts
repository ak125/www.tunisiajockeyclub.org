import { BadRequestException, Injectable } from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import { compare, hash, hashSync } from 'bcryptjs';
import { PrismaService } from '../prisma/prisma.service';
import { normaliserRole, type UtilisateurSession } from './roles';

// Empreinte bcrypt aléatoire : la comparaison coûte le même temps, que l'email
// existe ou non (évite de deviner les comptes au chronomètre).
const EMPREINTE_FACTICE = hashSync(randomBytes(16).toString('hex'), 10);

const CHAMPS = {
  id: true,
  email: true,
  firstName: true,
  lastName: true,
  role: true,
  isActive: true,
  mustChangePassword: true,
  passwordChangedAt: true,
} as const;

/** Coût bcrypt des mots de passe enregistrés. */
export const COUT_BCRYPT = 12;

@Injectable()
export class AuthService {
  constructor(private readonly prisma: PrismaService) {}

  /** Identifiants corrects et compte actif : l'utilisateur ; sinon null. */
  async verifierIdentifiants(
    email: string,
    motDePasse: string,
  ): Promise<UtilisateurSession | null> {
    const utilisateur = await this.prisma.user.findUnique({
      where: { email: email.trim().toLowerCase() },
      select: { ...CHAMPS, password: true },
    });
    const valide = await compare(
      motDePasse,
      utilisateur?.password || EMPREINTE_FACTICE,
    );
    if (!utilisateur || !valide || !utilisateur.isActive) return null;
    return versSession(utilisateur);
  }

  /**
   * Relu à chaque requête : rôle à jour, compte désactivé = déconnecté.
   * `ouverteLe` : ouverture de la session (ms) ; une session ouverte avant le
   * dernier changement de mot de passe est fermée.
   */
  async utilisateurActif(
    id: string,
    ouverteLe = 0,
  ): Promise<UtilisateurSession | null> {
    const utilisateur = await this.prisma.user.findUnique({
      where: { id },
      select: CHAMPS,
    });
    if (!utilisateur || !utilisateur.isActive) return null;
    if (
      utilisateur.passwordChangedAt &&
      utilisateur.passwordChangedAt.getTime() > ouverteLe
    )
      return null;
    return versSession(utilisateur);
  }

  /**
   * Changement de son propre mot de passe. Les autres sessions du compte
   * sont fermées ; l'appelant rouvre la sienne.
   */
  async changerMotDePasse(id: string, actuel: string, nouveau: string) {
    const utilisateur = await this.prisma.user.findUnique({
      where: { id },
      select: { password: true },
    });
    if (!utilisateur || !(await compare(actuel, utilisateur.password)))
      throw new BadRequestException({
        message: 'Mot de passe actuel incorrect.',
        erreurs: ['Mot de passe actuel incorrect.'],
        statusCode: 400,
      });
    if (actuel === nouveau)
      throw new BadRequestException({
        message: 'Le nouveau mot de passe doit être différent.',
        erreurs: ['Le nouveau mot de passe doit être différent.'],
        statusCode: 400,
      });
    await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id },
        data: {
          password: await hash(nouveau, COUT_BCRYPT),
          mustChangePassword: false,
          passwordChangedAt: new Date(),
        },
      }),
      this.prisma.accountEvent.create({
        data: { userId: id, actorId: id, action: 'mot_de_passe_change' },
      }),
    ]);
  }
}

function versSession(u: {
  id: string;
  email: string;
  firstName: string | null;
  lastName: string | null;
  role: string;
  mustChangePassword: boolean;
}): UtilisateurSession {
  return {
    id: u.id,
    email: u.email,
    firstName: u.firstName,
    lastName: u.lastName,
    role: normaliserRole(u.role),
    doitChangerMotDePasse: u.mustChangePassword,
  };
}
