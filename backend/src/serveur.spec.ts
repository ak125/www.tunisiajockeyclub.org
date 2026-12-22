import request from 'supertest';
import { creerServeur, type OptionsServeur } from './serveur';

function serveur(o: Partial<OptionsServeur> = {}) {
  return creerServeur({
    production: true,
    convexUrl: 'https://convex.test',
    fetch: (async () => new Response('1.0')) as typeof fetch,
    frontend: {
      dossierPublic: null,
      build: () => Promise.reject(new Error('pas de build dans ce test')),
    },
    ...o,
  });
}

describe('serveur web', () => {
  it('en-têtes de sécurité : CSP sans tiers, HSTS, pas de cadre, pas de signature Express', async () => {
    const r = await request(serveur()).get('/api/monitoring/live');
    expect(r.status).toBe(200);
    expect(r.headers['content-security-policy']).toContain(
      "default-src 'self'",
    );
    expect(r.headers['content-security-policy']).toContain(
      "frame-ancestors 'none'",
    );
    expect(r.headers['strict-transport-security']).toContain(
      'max-age=31536000',
    );
    expect(r.headers['x-frame-options']).toBe('DENY');
    expect(r.headers['permissions-policy']).toContain('camera=()');
    expect(r.headers['x-powered-by']).toBeUndefined();
    expect(r.headers['x-request-id']).toBeTruthy();
  });

  it('prête seulement si Convex répond', async () => {
    expect((await request(serveur()).get('/api/monitoring/ready')).status).toBe(
      200,
    );
    const enPanne = serveur({
      fetch: (async () => {
        throw new Error('réseau');
      }) as typeof fetch,
    });
    const r = await request(enPanne).get('/api/monitoring/ready');
    expect(r.status).toBe(503);
    expect(r.body).toEqual({ statut: 'indisponible', convex: false });
    expect(
      (
        await request(serveur({ convexUrl: undefined })).get(
          '/api/monitoring/ready',
        )
      ).status,
    ).toBe(503);
  });

  it('plus aucune API : toute adresse /api inconnue répond 404', async () => {
    expect((await request(serveur()).get('/api/courses')).status).toBe(404);
    expect((await request(serveur()).get('/api/auth/login')).status).toBe(404);
  });

  it('écriture venant d’un autre site refusée (403)', async () => {
    const r = await request(serveur())
      .post('/login')
      .set('Host', 'site.test')
      .set('Origin', 'https://pirate.test');
    expect(r.status).toBe(403);
  });

  it('tentatives de connexion limitées par adresse (429), pas la navigation', async () => {
    const app = serveur({
      limites: { lecture: 1000, ecriture: 1000, connexion: 2 },
    });
    const tenter = () =>
      request(app)
        .post('/login')
        .set('Host', 'site.test')
        .set('Origin', 'https://site.test');
    expect((await tenter()).status).not.toBe(429);
    expect((await tenter()).status).not.toBe(429);
    const r = await tenter();
    expect(r.status).toBe(429);
    expect(r.headers['retry-after']).toBeTruthy();
    expect((await request(app).get('/api/monitoring/live')).status).toBe(200);
  });

  it('une erreur de rendu donne une page 500 sans détail technique', async () => {
    const r = await request(serveur()).get('/courses');
    expect(r.status).toBe(500);
    expect(r.text).toBe('Erreur interne du serveur.');
  });
});
