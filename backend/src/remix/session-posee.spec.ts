import express from 'express';
import session from 'express-session';
import request from 'supertest';
import { laisserLeCookieDeLaPage, poseCookieSession } from './session-posee';

function application() {
  const app = express();
  app.use(
    session({
      name: 'tjc.sid',
      secret: 'essai',
      resave: false,
      saveUninitialized: false,
      rolling: true,
    }),
  );
  app.get('/ouvrir', (req, res) => {
    (req.session as unknown as { n: number }).n = 1;
    res.send('ok');
  });
  // Page qui recopie le cookie d'une nouvelle session décidée par l'API.
  app.get('/page-rouvre', (req, res) => {
    laisserLeCookieDeLaPage(req, res);
    res.append('Set-Cookie', 'tjc.sid=nouvelle; Path=/; HttpOnly');
    res.send('ok');
  });
  app.get('/page-simple', (req, res) => {
    laisserLeCookieDeLaPage(req, res);
    res.send('ok');
  });
  return app;
}

describe('cookie de session posé par la page', () => {
  it('le cookie recopié depuis l’API est le seul posé', async () => {
    const agent = request.agent(application());
    await agent.get('/ouvrir').expect(200);
    const r = await agent.get('/page-rouvre').expect(200);
    expect(r.headers['set-cookie']).toEqual([
      'tjc.sid=nouvelle; Path=/; HttpOnly',
    ]);
  });

  it('sans cookie recopié, la session de la page est renouvelée comme avant', async () => {
    const agent = request.agent(application());
    await agent.get('/ouvrir').expect(200);
    const r = await agent.get('/page-simple').expect(200);
    expect(r.headers['set-cookie']?.[0]).toMatch(/^tjc\.sid=s%3A/);
  });

  it('détection du cookie de session', () => {
    const avec = (v: unknown) => ({ getHeader: () => v }) as never;
    expect(poseCookieSession(avec(['a=1', 'tjc.sid=x']))).toBe(true);
    expect(poseCookieSession(avec('tjc.sid=; Expires=Thu, 01 Jan 1970'))).toBe(
      true,
    );
    expect(poseCookieSession(avec(['autre.tjc.sid=x']))).toBe(false);
    expect(poseCookieSession(avec(undefined))).toBe(false);
  });
});
