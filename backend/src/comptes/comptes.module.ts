import { Module } from '@nestjs/common';
import { ComptesController } from './comptes.controller';
import { PrismaService } from '../prisma/prisma.service';
import { ComptesService } from './comptes.service';

@Module({
  controllers: [ComptesController],
  providers: [ComptesService, PrismaService],
})
export class ComptesModule {}
