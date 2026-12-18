import { Module } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { ProfilsController } from './profils.controller';

@Module({
  controllers: [ProfilsController],
  providers: [PrismaService],
})
export class ProfilsModule {}
