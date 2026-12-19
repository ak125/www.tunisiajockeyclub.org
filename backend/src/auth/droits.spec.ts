import {
  Controller,
  type ExecutionContext,
  Get,
  INestApplication,
  Post,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import { hashSync } from 'bcryptjs';
import request from 'supertest';
import { origineAutorisee } from '../security/origine';
import {
  estAppelInterne,
  estTentativeConnexion,
  LIMITES,
} from '../security/security.module';
import { AuthService } from './auth.service';
import { CookieSerializer } from './cookie-serializer';
import {
  GlobalAuthGuard,
  OuvertAvecMotDePasseProvisoire,
  Public,
} from './global-auth.guard';
import { normaliserRole, Roles, type UtilisateurSession } from './roles';

// ------------------------------------------------------------ garde globale

@Controller('t')
class RoutesEssai {
  @Public() @Get('public') public() {
    return 'ok';
  }
  @Get('connecte') connecte() {
    return 'ok';
  }
  @Roles('admin') @Get('admin') admin() {
    return 'ok';
  }
  @Roles('operator', 'admin') @Post('saisie') saisie() {
    return 'ok';
  }
  @OuvertAvecMotDePasseProvisoire() @Get('moi') moi() {
    return 'ok';
  }
}

@Roles('admin')
@Controller('classe-admin')
class ClasseAdmin {
  @Get() prive() {
    return 'ok';
  }
  @Public() @Get('sante') sante() {
    return 'ok';
  }
}

@Public()
@Controller('classe-publique')
class ClassePublique {
  @Get() lecture() {
    return 'ok';
  }
  @Roles('admin') @Post('vider') vider() {
    return 'ok';
  }
}

const identites = {
  membre: {
    id: 'u1',
    email: 'membre@example.invalid',
    firstName: null,
    lastName: null,
    role: 'member',
    doitChangerMotDePasse: false,
  },
  operateur: {
    id: 'u2',
    email: 'op@example.invalid',
    firstName: null,
    lastName: null,
    role: 'operator',
    doitChangerMotDePasse: false,
  },
  admin: {
    id: 'u3',
    email: 'admin@example.invalid',
    firstName: null,
    lastName: null,
    role: 'admin',
    doitChangerMotDePasse: false,
  },
  provisoire: {
    id: 'u4',
    email: 'provisoire@example.invalid',
    firstName: null,
    lastName: null,
    role: 'admin',
    doitChangerMotDePasse: true,
  },
} satisfies Record<string, UtilisateurSession>;

describe('droits : garde globale', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [RoutesEssai, ClasseAdmin, ClassePublique],
    }).compile();
    app = module.createNestApplication();
    // Identité fictive posée comme le ferait la session Passport.
    app.use((req: any, _res: unknown, next: () => void) => {
      const qui = req.headers['x-identite'];
      if (typeof qui === 'string')
        req.user = identites[qui as keyof typeof identites];
      next();
    });
    app.useGlobalGuards(new GlobalAuthGuard(app.get(Reflector)));
    await app.init();
  });
  afterAll(() => app.close());

  it.each([
    ['route publique, visiteur', 'get', '/t/public', undefined, 200],
    ['route privée, visiteur', 'get', '/t/connecte', undefined, 401],
    ['route privée, membre', 'get', '/t/connecte', 'membre', 200],
    ['admin, visiteur', 'get', '/t/admin', undefined, 401],
    ['admin, membre', 'get', '/t/admin', 'membre', 403],
    ['admin, opérateur', 'get', '/t/admin', 'operateur', 403],
    ['admin, administrateur', 'get', '/t/admin', 'admin', 200],
    ['saisie, membre', 'post', '/t/saisie', 'membre', 403],
    ['saisie, opérateur', 'post', '/t/saisie', 'operateur', 201],
    ['classe admin, membre', 'get', '/classe-admin', 'membre', 403],
    ['classe admin, administrateur', 'get', '/classe-admin', 'admin', 200],
    [
      'classe admin, @Public de méthode',
      'get',
      '/classe-admin/sante',
      undefined,
      200,
    ],
    ['classe publique, lecture', 'get', '/classe-publique', undefined, 200],
    [
      'classe publique, @Roles de méthode, visiteur',
      'post',
      '/classe-publique/vider',
      undefined,
      401,
    ],
    [
      'classe publique, @Roles de méthode, membre',
      'post',
      '/classe-publique/vider',
      'membre',
      403,
    ],
    [
      'mot de passe provisoire : route privée fermée',
      'get',
      '/t/connecte',
      'provisoire',
      403,
    ],
    [
      'mot de passe provisoire : même en administrateur',
      'get',
      '/t/admin',
      'provisoire',
      403,
    ],
    [
      'mot de passe provisoire : session ouverte',
      'get',
      '/t/moi',
      'provisoire',
      200,
    ],
    [
      'mot de passe provisoire : page publique',
      'get',
      '/t/public',
      'provisoire',
      200,
    ],
  ] as const)('%s', async (_nom, methode, url, qui, attendu) => {
    const r = request(app.getHttpServer())[methode](url);
    if (qui) r.set('x-identite', qui);
    await r.expect(attendu);
  });
});

// ------------------------------------------------------------ identifiants et session

describe('droits : identifiants et session', () => {
  const motDePasse = 'Essai-Unitaire-2026!';
  const empreinte = hashSync(motDePasse, 4);
  const base: Record<string, any> = {
    'actif@example.invalid': {
      id: 'a',
      email: 'actif@example.invalid',
      firstName: 'A',
      lastName: null,
      role: 'super_admin',
      isActive: true,
      mustChangePassword: false,
      passwordChangedAt: null,
      password: empreinte,
    },
    'inactif@example.invalid': {
      id: 'b',
      email: 'inactif@example.invalid',
      firstName: null,
      lastName: null,
      role: 'member',
      isActive: false,
      mustChangePassword: false,
      passwordChangedAt: null,
      password: empreinte,
    },
  };
  const prisma = {
    user: {
      findUnique: jest.fn(async ({ where }: any) =>
        where.email
          ? (base[where.email] ?? null)
          : (Object.values(base).find((u) => u.id === where.id) ?? null),
      ),
    },
  };
  const auth = new AuthService(prisma as any);

  it('bon mot de passe : utilisateur sans mot de passe, rôle normalisé', async () => {
    const u = await auth.verifierIdentifiants(
      ' ACTIF@example.invalid ',
      motDePasse,
    );
    expect(u).toEqual({
      id: 'a',
      email: 'actif@example.invalid',
      firstName: 'A',
      lastName: null,
      role: 'admin',
      doitChangerMotDePasse: false,
    });
    expect(u).not.toHaveProperty('password');
  });

  it('mauvais mot de passe, email inconnu, compte désactivé : refusés', async () => {
    expect(
      await auth.verifierIdentifiants('actif@example.invalid', 'faux'),
    ).toBeNull();
    expect(
      await auth.verifierIdentifiants('inconnu@example.invalid', motDePasse),
    ).toBeNull();
    expect(
      await auth.verifierIdentifiants('inactif@example.invalid', motDePasse),
    ).toBeNull();
  });

  it("la session ne garde que l'identifiant ; le rôle est relu à chaque requête", async () => {
    const s = new CookieSerializer(auth);
    const enSession = await new Promise((ok) =>
      s.serializeUser(identites.admin, (_e, v) => ok(v)),
    );
    expect(enSession).toEqual({ id: 'u3', ouverteLe: expect.any(Number) });

    base['actif@example.invalid'].role = 'member';
    const relu = await new Promise((ok) =>
      s.deserializeUser({ id: 'a' }, (_e, u) => ok(u)),
    );
    expect(relu).toMatchObject({ id: 'a', role: 'member' });

    base['actif@example.invalid'].isActive = false;
    const desactive = await new Promise((ok) =>
      s.deserializeUser({ id: 'a' }, (_e, u) => ok(u)),
    );
    expect(desactive).toBe(false);
  });

  it('une session ouverte avant le dernier changement de mot de passe est fermée', async () => {
    const compte = base['actif@example.invalid'];
    compte.isActive = true;
    compte.passwordChangedAt = new Date('2026-12-19T10:00:00Z');
    const s = new CookieSerializer(auth);
    const lire = (ouverteLe?: number) =>
      new Promise((ok) =>
        s.deserializeUser({ id: 'a', ouverteLe }, (_e, u) => ok(u)),
      );
    expect(await lire(Date.parse('2026-12-19T09:59:59Z'))).toBe(false);
    expect(await lire(undefined)).toBe(false);
    expect(await lire(Date.parse('2026-12-19T10:00:01Z'))).toMatchObject({
      id: 'a',
    });
    compte.passwordChangedAt = null;
  });

  it('rôles inconnus ramenés au moins privilégié', () => {
    expect(normaliserRole('ADMIN')).toBe('admin');
    expect(normaliserRole('handicapper')).toBe('member');
    expect(normaliserRole(undefined)).toBe('member');
  });
});

// ------------------------------------------------------------ origine et limites

describe('droits : origine des écritures et limites', () => {
  const executer = (req: any) => {
    let statut = 0;
    let suite = false;
    const res: any = {
      status: (s: number) => ((statut = s), res),
      json: () => res,
    };
    origineAutorisee(['https://admin.example'])(
      { get: (h: string) => req.headers[h.toLowerCase()], ...req },
      res,
      () => (suite = true),
    );
    return suite ? 'accepté' : statut;
  };

  it.each([
    [
      'GET intersite',
      {
        method: 'GET',
        headers: { origin: 'https://evil.example', host: 'site.example' },
      },
      'accepté',
    ],
    [
      'POST même origine',
      {
        method: 'POST',
        headers: { origin: 'https://site.example', host: 'site.example' },
      },
      'accepté',
    ],
    [
      'POST origine listée',
      {
        method: 'POST',
        headers: { origin: 'https://admin.example', host: 'site.example' },
      },
      'accepté',
    ],
    [
      'POST autre origine',
      {
        method: 'POST',
        headers: { origin: 'https://evil.example', host: 'site.example' },
      },
      403,
    ],
    [
      'POST navigateur cross-site sans Origin',
      {
        method: 'POST',
        headers: { 'sec-fetch-site': 'cross-site', host: 'site.example' },
      },
      403,
    ],
    [
      'POST serveur à serveur',
      { method: 'POST', headers: { host: 'site.example' } },
      'accepté',
    ],
    [
      'DELETE origine invalide',
      { method: 'DELETE', headers: { origin: 'null', host: 'site.example' } },
      403,
    ],
  ])('%s', (_nom, req, attendu) => {
    expect(executer(req)).toBe(attendu);
  });

  it('limite stricte seulement sur les POST de connexion', () => {
    expect(
      estTentativeConnexion({ method: 'POST', url: '/api/auth/login' }),
    ).toBe(true);
    expect(
      estTentativeConnexion({
        method: 'POST',
        url: '/login?redirectTo=/admin',
      }),
    ).toBe(true);
    expect(
      estTentativeConnexion({ method: 'POST', url: '/api/auth/logout' }),
    ).toBe(false);
    expect(estTentativeConnexion({ method: 'GET', url: '/login' })).toBe(false);
  });

  it('limites : lecture, écriture et connexion comptées à part', () => {
    const ctx = (method: string, url = '/') =>
      ({
        switchToHttp: () => ({ getRequest: () => ({ method, url }) }),
      }) as unknown as ExecutionContext;
    const actives = (method: string, url?: string) =>
      LIMITES.filter((l) => !l.skipIf(ctx(method, url))).map((l) => l.name);
    expect(actives('GET', '/races/1')).toEqual(['lecture']);
    expect(actives('HEAD')).toEqual(['lecture']);
    expect(actives('POST', '/api/auth/logout')).toEqual(['ecriture']);
    expect(actives('POST', '/api/auth/login')).toEqual([
      'ecriture',
      'connexion',
    ]);
    // Une navigation normale ne doit jamais approcher la limite.
    const lecture = LIMITES.find((l) => l.name === 'lecture');
    expect(lecture?.limit).toBeGreaterThanOrEqual(300);
  });

  it('appel interne exempté, visiteur relayé par le proxy compté', () => {
    expect(
      estAppelInterne({ headers: {}, socket: { remoteAddress: '127.0.0.1' } }),
    ).toBe(true);
    expect(
      estAppelInterne({
        headers: { 'x-forwarded-for': '203.0.113.7' },
        socket: { remoteAddress: '127.0.0.1' },
      }),
    ).toBe(false);
    expect(
      estAppelInterne({
        headers: {},
        socket: { remoteAddress: '203.0.113.7' },
      }),
    ).toBe(false);
  });
});
