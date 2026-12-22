import 'dotenv/config';
import { getPublicDir, getServerBuild, startDevServer } from '@fafa/frontend';
import { journal } from './journal/journal';
import { creerServeur } from './serveur';

async function demarrer() {
  const production = process.env.NODE_ENV === 'production';
  if (production && !process.env.CONVEX_URL) {
    journal.error('CONVEX_URL manquante : démarrage refusé.', 'Démarrage');
    process.exit(1);
  }
  const vite = production ? null : await startDevServer();
  const app = creerServeur({
    production,
    convexUrl: process.env.CONVEX_URL,
    frontend: {
      dossierPublic: production ? getPublicDir() : null,
      dev: vite?.middlewares,
      build: getServerBuild,
    },
  });
  const port = Number(process.env.PORT || 3000);
  const serveur = app.listen(port, () =>
    journal.log(`Serveur opérationnel sur le port ${port}.`, 'Démarrage'),
  );
  // Arrêt propre (docker stop) : on finit les requêtes en cours.
  process.once('SIGTERM', () => {
    journal.log('Arrêt demandé.', 'Démarrage');
    serveur.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 10_000).unref();
  });
}

demarrer().catch((e: unknown) => {
  journal.error(
    'Échec du démarrage du serveur',
    e instanceof Error ? (e.stack ?? e.message) : String(e),
    'Démarrage',
  );
  process.exit(1);
});
