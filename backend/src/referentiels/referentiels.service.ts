import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { PrismaService } from '../prisma/prisma.service';
import { nomPersonne } from '../common/personnes';
import { SCHEMAS, type TypeReferentiel } from './referentiels.schemas';

type Fiche = Record<string, unknown>;
type Ligne = Record<string, unknown>;

/** Accès commun aux cinq tables (les délégués Prisma ont la même forme). */
interface Delegue {
  findMany(args: object): Promise<Ligne[]>;
  findUnique(args: object): Promise<Ligne | null>;
  create(args: object): Promise<Ligne>;
  update(args: object): Promise<Ligne>;
}

interface Definition {
  modele: 'racecourse' | 'horse' | 'jockey' | 'trainer' | 'owner';
  /** Correspondance champ du formulaire → colonne Prisma. */
  colonnes: Record<string, string>;
  /** Colonnes DECIMAL / DATE à convertir. */
  decimales?: string[];
  dates?: string[];
  tri: object[];
  /** Texte de la liste : libellé principal et détail. */
  resume(l: Ligne): { libelle: string; detail: string | null };
  /** Message pour une valeur déjà prise (colonne unique). */
  doublon: string;
  /** Contrôle d'ensemble après fusion avec la fiche existante. */
  controle?(f: Fiche): string | null;
}

const s = (v: unknown) => (typeof v === 'string' ? v : null);

const DEFINITIONS: Record<TypeReferentiel, Definition> = {
  hippodromes: {
    modele: 'racecourse',
    colonnes: {
      nom: 'name',
      code: 'code',
      ville: 'location',
      typePiste: 'trackType',
      capacite: 'capacity',
    },
    tri: [{ name: 'asc' }],
    resume: (l) => ({
      libelle: String(l.name),
      detail: [l.code, l.location].filter(Boolean).join(' · '),
    }),
    doublon: 'Un hippodrome porte déjà ce code.',
  },
  chevaux: {
    modele: 'horse',
    colonnes: {
      nom: 'name',
      immatriculation: 'registrationNumber',
      dateNaissance: 'dateOfBirth',
      sexe: 'sex',
      robe: 'color',
      race: 'breed',
      pere: 'sireName',
      mere: 'damName',
      proprietaireId: 'ownerId',
      entraineurId: 'trainerId',
      actif: 'isActive',
    },
    dates: ['dateOfBirth'],
    tri: [{ name: 'asc' }],
    resume: (l) => ({
      libelle: String(l.name),
      detail: s(l.registrationNumber),
    }),
    doublon: 'Un cheval porte déjà cette immatriculation.',
    controle: (f) =>
      typeof f.dateNaissance === 'string' &&
      Date.parse(`${f.dateNaissance}T00:00:00Z`) > Date.now()
        ? 'Date de naissance dans le futur.'
        : null,
  },
  jockeys: {
    modele: 'jockey',
    colonnes: {
      prenom: 'firstName',
      nom: 'lastName',
      licence: 'licenseNumber',
      poidsKg: 'weightKg',
      tailleCm: 'heightCm',
      actif: 'isActive',
    },
    decimales: ['weightKg'],
    tri: [{ lastName: 'asc' }, { firstName: 'asc' }],
    resume: (l) => ({
      libelle: nomPersonne(l as never) ?? `Licence ${String(l.licenseNumber)}`,
      detail: `Licence ${String(l.licenseNumber)}`,
    }),
    doublon: 'Un jockey porte déjà cette licence.',
  },
  entraineurs: {
    modele: 'trainer',
    colonnes: {
      prenom: 'firstName',
      nom: 'lastName',
      licence: 'licenseNumber',
      lieuEcurie: 'stableLocation',
      specialite: 'specialization',
      anneesExperience: 'yearsExperience',
      actif: 'isActive',
    },
    tri: [{ lastName: 'asc' }, { firstName: 'asc' }],
    resume: (l) => ({
      libelle: nomPersonne(l as never) ?? `Licence ${String(l.licenseNumber)}`,
      detail: `Licence ${String(l.licenseNumber)}`,
    }),
    doublon: 'Un entraîneur porte déjà cette licence.',
  },
  proprietaires: {
    modele: 'owner',
    colonnes: {
      prenom: 'firstName',
      nom: 'lastName',
      ecurie: 'stableName',
      couleurs: 'colorsDescription',
      numeroEnregistrement: 'registrationNumber',
      actif: 'isActive',
    },
    tri: [{ stableName: 'asc' }, { lastName: 'asc' }],
    resume: (l) => ({
      libelle: s(l.stableName) ?? nomPersonne(l as never) ?? 'Sans nom',
      detail: s(l.stableName) ? nomPersonne(l as never) : null,
    }),
    doublon: 'Un propriétaire porte déjà ce numéro d’enregistrement.',
    controle: (f) =>
      f.nom || f.ecurie ? null : 'Donnez au moins un nom ou une écurie.',
  },
};

function refus(erreurs: string[]): never {
  throw new BadRequestException({
    message: erreurs[0],
    erreurs,
    statusCode: 400,
  });
}

/**
 * Référentiels : création et modification, jamais de suppression (une fiche
 * citée par une course doit rester) ; un cheval ou une personne qui ne court
 * plus est désactivé. Les hippodromes n'ont pas d'état actif.
 */
@Injectable()
export class ReferentielsService {
  constructor(private readonly prisma: PrismaService) {}

  private delegue(type: TypeReferentiel): Delegue {
    return this.prisma[DEFINITIONS[type].modele] as unknown as Delegue;
  }

  async liste(type: TypeReferentiel) {
    const d = DEFINITIONS[type];
    const lignes = await this.delegue(type).findMany({
      orderBy: d.tri,
      take: 1000,
    });
    return lignes.map((l) => ({
      id: String(l.id),
      ...d.resume(l),
      actif: typeof l.isActive === 'boolean' ? l.isActive : null,
    }));
  }

  async fiche(type: TypeReferentiel, id: string): Promise<Fiche> {
    const l = await this.delegue(type).findUnique({ where: { id } });
    if (!l) throw new NotFoundException('Fiche introuvable');
    return this.versFiche(type, l);
  }

  async creer(type: TypeReferentiel, corps: unknown) {
    const saisie = this.valider(type, SCHEMAS[type], corps);
    this.controler(type, saisie);
    const l = await this.ecrire(type, () =>
      this.delegue(type).create({ data: this.versColonnes(type, saisie) }),
    );
    return { id: String(l.id) };
  }

  async modifier(type: TypeReferentiel, id: string, corps: unknown) {
    const saisie = this.valider(type, SCHEMAS[type].partial(), corps);
    const actuelle = await this.fiche(type, id);
    this.controler(type, { ...actuelle, ...saisie });
    await this.ecrire(type, () =>
      this.delegue(type).update({
        where: { id },
        data: this.versColonnes(type, saisie),
      }),
    );
    return { id };
  }

  private valider(
    type: TypeReferentiel,
    schema: z.ZodType,
    corps: unknown,
  ): Fiche {
    const r = schema.safeParse(corps);
    if (!r.success) refus(r.error.issues.map((i) => i.message));
    const saisie = r.data as Fiche;
    // Champs propres à ce type seulement (un champ inconnu est ignoré).
    const connus = Object.keys(DEFINITIONS[type].colonnes);
    return Object.fromEntries(
      Object.entries(saisie).filter(([k]) => connus.includes(k)),
    );
  }

  private controler(type: TypeReferentiel, fiche: Fiche) {
    const erreur = DEFINITIONS[type].controle?.(fiche);
    if (erreur) refus([erreur]);
  }

  private versColonnes(type: TypeReferentiel, saisie: Fiche) {
    const d = DEFINITIONS[type];
    const data: Record<string, unknown> = {};
    for (const [champ, valeur] of Object.entries(saisie)) {
      if (valeur === undefined) continue;
      const colonne = d.colonnes[champ]!;
      data[colonne] =
        d.dates?.includes(colonne) && typeof valeur === 'string'
          ? new Date(`${valeur}T00:00:00Z`)
          : valeur;
    }
    return data;
  }

  private versFiche(type: TypeReferentiel, l: Ligne): Fiche {
    const d = DEFINITIONS[type];
    const fiche: Fiche = { id: l.id };
    for (const [champ, colonne] of Object.entries(d.colonnes)) {
      const v = l[colonne];
      fiche[champ] =
        v instanceof Date
          ? v.toISOString().slice(0, 10)
          : v instanceof Prisma.Decimal
            ? Number(v)
            : (v ?? null);
    }
    return fiche;
  }

  /** Doublon → 409 ; référence inconnue (propriétaire, entraîneur) → 400. */
  private async ecrire<T>(
    type: TypeReferentiel,
    f: () => Promise<T>,
  ): Promise<T> {
    try {
      return await f();
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError) {
        if (e.code === 'P2002') {
          const message = DEFINITIONS[type].doublon;
          throw new ConflictException({
            message,
            erreurs: [message],
            statusCode: 409,
          });
        }
        if (e.code === 'P2003') refus(['Propriétaire ou entraîneur inconnu.']);
        if (e.code === 'P2025')
          throw new NotFoundException('Fiche introuvable');
      }
      throw e;
    }
  }
}
