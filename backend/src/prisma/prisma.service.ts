import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleDestroy {
  /** Ferme les connexions à la base lors d'un arrêt propre. */
  async onModuleDestroy() {
    await this.$disconnect();
  }
}
