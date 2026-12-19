import express from 'express';
import request from 'supertest';
import {
  Journal,
  avecReference,
  correlationRequetes,
  masquer,
} from './journal';

function capture() {
  const lignes: string[] = [];
  const j = new Journal('json', (l) => lignes.push(l), false);
  return { j, lignes, json: () => lignes.map((l) => JSON.parse(l)) };
}

describe('journal', () => {
  it('masque les adresses e-mail', () => {
    expect(masquer('échec pour membre.test@example.invalid')).toBe(
      'échec pour [email]',
    );
  });

  it('une ligne JSON par événement, contexte Nest reconnu, e-mail masqué', () => {
    const { j, json } = capture();
    j.warn('connexion refusée pour a.b@example.invalid', 'Auth');
    expect(json()).toEqual([
      expect.objectContaining({
        niveau: 'warn',
        contexte: 'Auth',
        message: 'connexion refusée pour [email]',
      }),
    ]);
  });

  it('debug coupé en production', () => {
    const { j, lignes } = capture();
    j.debug('détail');
    expect(lignes).toHaveLength(0);
  });

  it('référence technique propagée aux journaux du traitement', async () => {
    const { j, json } = capture();
    await avecReference('import-2026-12-19', async () => {
      await Promise.resolve();
      j.log('lot terminé', 'Import');
    });
    expect(json()[0].requeteId).toBe('import-2026-12-19');
  });

  it('chaque requête reçoit un identifiant, renvoyé et journalisé sans paramètres', async () => {
    const { j, json } = capture();
    const app = express();
    app.use(correlationRequetes(j));
    app.get('/api/courses', (_req, res) => {
      j.log('dans le contrôleur', 'Courses');
      res.json({ ok: true });
    });
    const rep = await request(app).get('/api/courses?email=x@example.invalid');
    const id = rep.headers['x-request-id'];
    expect(id).toMatch(/^[0-9a-f-]{36}$/);
    const [ctrl, http] = json();
    expect(ctrl).toMatchObject({
      requeteId: id,
      message: 'dans le contrôleur',
    });
    expect(http).toMatchObject({
      contexte: 'HTTP',
      requeteId: id,
      methode: 'GET',
      chemin: '/api/courses',
      statut: 200,
    });
    expect(JSON.stringify(json())).not.toContain('example.invalid');
  });

  it("identifiant entrant repris s'il est sûr, remplacé sinon", async () => {
    const { j } = capture();
    const app = express();
    app.use(correlationRequetes(j));
    app.get('/x', (_req, res) => {
      res.end();
    });
    expect(
      (await request(app).get('/x').set('X-Request-Id', 'abc12345-proxy'))
        .headers['x-request-id'],
    ).toBe('abc12345-proxy');
    expect(
      (await request(app).get('/x').set('X-Request-Id', '<script>')).headers[
        'x-request-id'
      ],
    ).not.toBe('<script>');
  });

  it('erreurs 5xx en niveau error, sondes ignorées', async () => {
    const { j, json } = capture();
    const app = express();
    app.use(correlationRequetes(j));
    app.get('/api/monitoring/live', (_req, res) => {
      res.end();
    });
    app.get('/boom', (_req, res) => {
      res.status(503).end();
    });
    await request(app).get('/api/monitoring/live');
    await request(app).get('/boom');
    expect(json()).toEqual([
      expect.objectContaining({ niveau: 'error', statut: 503 }),
    ]);
  });
});
