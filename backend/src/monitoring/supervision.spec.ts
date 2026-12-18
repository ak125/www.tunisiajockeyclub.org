import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Prisma } from '@prisma/client';
import { baseIndisponible } from '../auth/base-indisponible.filter';
import { MesuresHttp } from '../journal/mesures-http';
import { lireEtatSauvegarde } from './indicateurs.service';
import {
  evaluerAlertes,
  seuilsDepuisEnv,
  type EtatSysteme,
} from './monitoring.service';

const seuils = seuilsDepuisEnv({});

function etatSain(): EtatSysteme {
  return {
    heure: '2026-12-19T10:00:00.000Z',
    processus: { uptimeS: 100, memoireRssMo: 200, boucleP99Ms: 20 },
    base: { ok: true, latenceMs: 5 },
    http: {
      fenetreMinutes: 10,
      requetes: 100,
      erreurs5xx: 0,
      tauxErreurPct: 0,
      p95Ms: 120,
    },
    metier: {
      courses: {
        derniereCourse: '2026-12-14',
        prochaineCourse: '2026-12-21',
        aVenir30Jours: 3,
        resultatsEnRetard: 0,
        arriveesIncoherentes: 0,
      },
      ratings: { chevauxAvecRating: 40, enAttenteDeValidation: 0 },
      sauvegarde: {
        configuree: true,
        derniere: '2026-12-19T02:00:00.000Z',
        ageHeures: 8,
        reussie: true,
        tailleOctets: 1000,
      },
    },
  };
}

const codes = (e: EtatSysteme) =>
  evaluerAlertes(e, seuils).map((a) => `${a.gravite}:${a.code}`);

describe('alertes de supervision', () => {
  it('état sain : aucune alerte', () => {
    // ERREUR VOLONTAIRE (preuve étape 08) : cette branche ne doit jamais être fusionnée.
    expect(codes(etatSain())).toEqual(['critique:INEXISTANTE']);
  });

  it('base indisponible : critique, sans fausses valeurs métier', () => {
    const e = {
      ...etatSain(),
      base: { ok: false, latenceMs: null },
      metier: null,
    };
    expect(codes(e)).toEqual([
      'critique:BASE_INDISPONIBLE',
      'critique:INDICATEURS_INDISPONIBLES',
    ]);
  });

  it('taux d’erreurs : seulement au-delà du volume minimal', () => {
    const peu = {
      ...etatSain(),
      http: {
        ...etatSain().http,
        requetes: 5,
        erreurs5xx: 3,
        tauxErreurPct: 60,
      },
    };
    expect(codes(peu)).toEqual([]);
    const beaucoup = {
      ...etatSain(),
      http: {
        ...etatSain().http,
        requetes: 100,
        erreurs5xx: 10,
        tauxErreurPct: 10,
      },
    };
    expect(codes(beaucoup)).toEqual(['critique:ERREURS_HTTP']);
  });

  it('données métier : arrivées incohérentes critiques, retards en attention', () => {
    const e = etatSain();
    e.metier!.courses.arriveesIncoherentes = 1;
    e.metier!.courses.resultatsEnRetard = 2;
    e.metier!.ratings.enAttenteDeValidation = 4;
    expect(codes(e)).toEqual([
      'critique:ARRIVEES_INCOHERENTES',
      'attention:RESULTATS_EN_RETARD',
      'attention:RATINGS_EN_ATTENTE',
    ]);
  });

  it('sauvegarde : non suivie, en échec, trop ancienne', () => {
    const e = etatSain();
    e.metier!.sauvegarde = {
      configuree: false,
      derniere: null,
      ageHeures: null,
      reussie: null,
      tailleOctets: null,
    };
    expect(codes(e)).toEqual(['attention:SAUVEGARDE_NON_CONFIGUREE']);
    e.metier!.sauvegarde = {
      configuree: true,
      derniere: null,
      ageHeures: null,
      reussie: false,
      tailleOctets: null,
    };
    expect(codes(e)).toEqual(['critique:SAUVEGARDE_ECHEC']);
    e.metier!.sauvegarde = {
      configuree: true,
      derniere: 'x',
      ageHeures: 30,
      reussie: true,
      tailleOctets: 1,
    };
    expect(codes(e)).toEqual(['critique:SAUVEGARDE_ANCIENNE']);
  });

  it('seuils ajustables, valeurs invalides ignorées', () => {
    expect(
      seuilsDepuisEnv({
        SEUIL_P95_HTTP_MS: '800',
        SEUIL_TAUX_ERREUR_PCT: 'abc',
      }),
    ).toMatchObject({ p95HttpMs: 800, tauxErreurPct: 5 });
  });
});

describe('mesures HTTP', () => {
  it('fenêtre glissante, taux et p95', () => {
    let t = 0;
    const m = new MesuresHttp(60_000, () => t);
    for (let i = 1; i <= 20; i++) m.enregistrer(i === 20 ? 503 : 200, i * 10);
    expect(m.resume()).toEqual({
      fenetreMinutes: 1,
      requetes: 20,
      erreurs5xx: 1,
      tauxErreurPct: 5,
      p95Ms: 190,
    });
    t = 61_000;
    expect(m.resume()).toMatchObject({
      requetes: 0,
      p95Ms: null,
      tauxErreurPct: 0,
    });
  });
});

describe('état de sauvegarde', () => {
  const dossier = mkdtempSync(join(tmpdir(), 'tjc-svg-'));
  const maintenant = new Date('2026-12-19T10:00:00Z');

  it('fichier valide', async () => {
    const f = join(dossier, 'ok.json');
    writeFileSync(
      f,
      JSON.stringify({
        fin: '2026-12-19T04:00:00Z',
        reussie: true,
        tailleOctets: 2048,
      }),
    );
    expect(await lireEtatSauvegarde(f, maintenant)).toEqual({
      configuree: true,
      derniere: '2026-12-19T04:00:00.000Z',
      ageHeures: 6,
      reussie: true,
      tailleOctets: 2048,
    });
  });

  it('non configuré ou illisible', async () => {
    expect((await lireEtatSauvegarde(undefined, maintenant)).configuree).toBe(
      false,
    );
    expect(
      await lireEtatSauvegarde(join(dossier, 'absent.json'), maintenant),
    ).toMatchObject({ configuree: true, reussie: false });
  });
});

describe('erreurs de base', () => {
  it('base injoignable : reconnue (503), autres erreurs non', () => {
    const injoignable = new Prisma.PrismaClientKnownRequestError(
      "Can't reach database server",
      { code: 'P1001', clientVersion: 'x' },
    );
    const doublon = new Prisma.PrismaClientKnownRequestError(
      'Unique constraint failed',
      { code: 'P2002', clientVersion: 'x' },
    );
    expect(baseIndisponible(injoignable)).toBe(true);
    expect(
      baseIndisponible(new Prisma.PrismaClientInitializationError('down', 'x')),
    ).toBe(true);
    expect(baseIndisponible(doublon)).toBe(false);
    expect(baseIndisponible(new Error('autre'))).toBe(false);
  });
});
