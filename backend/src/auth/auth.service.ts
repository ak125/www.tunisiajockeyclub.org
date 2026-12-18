import { Injectable } from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import { compare, hashSync } from 'bcryptjs';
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
} as const;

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

  /** Relu à chaque requête : rôle à jour, compte désactivé = déconnecté. */
  async utilisateurActif(id: string): Promise<UtilisateurSession | null> {
    const utilisateur = await this.prisma.user.findUnique({
      where: { id },
      select: CHAMPS,
    });
    if (!utilisateur || !utilisateur.isActive) return null;
    return versSession(utilisateur);
  }
}

function versSession(u: {
  id: string;
  email: string;
  firstName: string | null;
  lastName: string | null;
  role: string;
}): UtilisateurSession {
  return {
    id: u.id,
    email: u.email,
    firstName: u.firstName,
    lastName: u.lastName,
    role: normaliserRole(u.role),
  };
}
