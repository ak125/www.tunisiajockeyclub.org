import { Injectable } from '@nestjs/common';
import { AuthService } from '../auth/auth.service';
import { PrismaService } from '../prisma/prisma.service';

/** Services exposés au rendu serveur React Router (contexte de chargement). */
@Injectable()
export class RemixService {
  constructor(
    public readonly prisma: PrismaService,
    public readonly auth: AuthService,
  ) {}

  public readonly getUser = ({ userId }: { userId: string }) =>
    this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, email: true },
    });
}
