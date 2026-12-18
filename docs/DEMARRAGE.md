# Démarrer Tunisia Jockey Club depuis zéro

Étape 02 de la migration vers le socle technique commun (décembre 2026).
Ce guide permet à une seconde personne d'installer, construire, démarrer et vérifier l'application
sur sa machine, sans toucher à aucun service partagé.

## Prérequis

| Outil | Version | Remarque |
|---|---|---|
| Node.js | 24 LTS (`.nvmrc`) | Build et démarrage vérifiés avec 24.22. Le Dockerfile reste en Node 18 jusqu'à l'étape 06. |
| npm | 10 ou 11 | Installé avec Node. |
| PostgreSQL | 16 ou 17 | `docker-compose.db.yml` fournit un PostgreSQL 17. |
| Redis | 7 | Sessions. Utiliser une instance locale dédiée. |

Matrice relevée le 18/12/2026 (Ubuntu 24.04, x86_64, OpenSSL 3.0) : TypeScript 5.1.6, Turbo 2.3.3,
Prisma 6.1.0, Vite 5.4.11, React Router 7.18.8 (Remix 2.15.2 avant l'étape 03B), NestJS 10.4.15, React 18.3.1, Express 4.21.2, connect-redis 5.2.0.

## 1. Installer et construire

```sh
export TURBO_TELEMETRY_DISABLED=1
npm ci
(cd backend && npx prisma generate)
npm run build
```

## 2. Base locale et Redis isolé

```sh
POSTGRES_PASSWORD=choisir-un-mot-de-passe docker compose -f docker-compose.db.yml up -d
redis-server --port 6390 --save "" --appendonly no --daemonize yes
```

Créez `backend/.env` (jamais commité) :

```sh
NODE_ENV=production
DATABASE_URL=postgresql://tjc:<mot-de-passe>@127.0.0.1:5432/tjc
DIRECT_URL=postgresql://tjc:<mot-de-passe>@127.0.0.1:5432/tjc
REDIS_URL=redis://127.0.0.1:6390
SESSION_SECRET=<32 caractères aléatoires>
DATABASE_ENCRYPTION_KEY=<32 caractères aléatoires>
# Coupe tout appel à l'ancien Supabase : l'adresse ne répond pas.
SUPABASE_URL=http://127.0.0.1:9
SUPABASE_ANON_KEY=disabled
SUPABASE_SERVICE_ROLE_KEY=disabled
```

## 3. Schéma et données

Deux scénarios, avec la même migration de base `0_init` :

**Base vierge** (cas normal) :

```sh
cd backend
npx prisma migrate deploy
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f prisma/fixtures/demo.sql
```

`demo.sql` charge des données **fictives** et toujours identiques : 2 courses sur 1 hippodrome
(la première terminée avec résultats, la seconde à venir), 4 chevaux, 6 partants distincts,
3 lignes d'historique de rating. Tous les noms commencent par « TEST ».
Les comptes n'ont pas de mot de passe utilisable.

**Copie restaurée de l'ancienne base Supabase** (voir `docs/RECONSTRUCTION.md`) :

```sh
DB=tjc ./restore.sh                     # depuis le dossier de sauvegarde, hors dépôt
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f backend/prisma/legacy/align-supabase-restore.sql
cd backend && npx prisma migrate resolve --applied 0_init
npx prisma migrate status               # doit afficher « Database schema is up to date! »
```

Le script d'alignement convertit les identifiants uuid en texte et ajoute les colonnes et tables
attendues par Prisma, sans supprimer de ligne. Les 4 tables de l'ancien système de tournois restent en place,
hors Prisma. Ne lancez jamais ce script sur une base créée par `0_init`.

Vérifié le 18/12/2026 : base vierge identique au schéma Prisma ; copie restaurée à jour,
avec les mêmes nombres de lignes avant et après alignement.

## 4. Démarrer et vérifier

```sh
cd backend && node dist/main     # http://localhost:3000
```

Contrôles attendus sur la base de démonstration :

| Requête | Attendu |
|---|---|
| `GET /` | 200 |
| `GET /api/dashboard/stats` | 200, `totalRaces: 2`, `totalHorses: 4`, `source: "prisma"` |
| `GET /races/00000000-0000-4000-8006-000000000001` | 200 (affiche aujourd'hui une course fictive : voir défauts) |
| `GET /api/monitoring/health` | 200 |

**Attention :** en `NODE_ENV=production`, une adresse IP ne peut charger que 5 pages par tranche de 15 minutes
(défaut D1). Pour naviguer librement en local, redémarrez le serveur ou utilisez `NODE_ENV=development`
(le front passe alors par le serveur Vite, plus lent).

## Défauts de départ relevés à l'étape 02

Constatés le 18/12/2026 sur la base de démonstration, en local. Ils ne sont **pas** corrigés ici,
sauf mention contraire, et seront traités dans les étapes suivantes.

| # | Défaut | Preuve | Gravité |
|---|---|---|---|
| D1 | Le limiteur « auth » s'applique à toutes les routes : 5 requêtes par IP et par 15 minutes en production | 5ᵉ requête sur `/mentions-legales` : 429 | Bloquant pour la mise en ligne |
| D2 | La fiche course n'affiche pas la course demandée mais « Course Mock 1 » après une erreur Prisma | `/races/<course 1>` : 200 avec données fictives ; `PrismaClientValidationError` dans les journaux | Faux résultats affichés |
| D3 | `/api/courses` renvoie un programme Ben Guerdane écrit dans le code, pas la base | Réponse identique quelle que soit la base | Faux résultats affichés |
| D4 | `/api/horses` renvoie 2 chevaux de secours (`source: "fallback"`) au lieu de la base | Réponse avec `source: "fallback"` | Faux résultats affichés |
| D5 | `/courses` répond 400 avec la pile d'erreur : fichier de route vide | Réponse 400 contenant `stack` | Fuite d'informations techniques |
| D6 | Erreur d'hydratation React (#425) sur l'accueil, la fiche course et les jockeys | Erreur JS dans le navigateur | Moyenne |
| D7 | Affichage mobile inutilisable : la barre latérale recouvre le contenu à 390 px | Captures mobiles | Moyenne |
| D8 | Aucun test ne se lance : Vitest échoue au démarrage (`@vitejs/plugin-react` absent), Jest trouve deux configurations, le backend n'a aucun fichier de test. Les `backend/test-*.js` sont des scripts qui se connectent à une base, pas des tests | Sorties de `vitest run` et `jest --listTests` | Pas de filet de sécurité |
| D9 | Environ 900 Ko de JavaScript chargés sur chaque page | Mesure navigateur, production | Moyenne |
| D10 | Lint et typecheck en échec (1009 et 139 erreurs) | `npm run lint`, `npm run typecheck` | Étape 03 |

Corrigés dans cette étape parce qu'ils empêchaient tout démarrage :
- `MainLayout` utilisait un composant `Sidebar` non importé : toutes les pages répondaient 500.
- La migration Prisma initiale ne créait que 2 tables sur 16 : remplacée par `0_init`, qui crée tout le schéma.

## Référence HTTP (production, base de démonstration, 18/12/2026)

| Route | Code | Temps | Taille |
|---|---|---|---|
| `/` | 200 | 0,51 s | 84 Ko |
| `/login` | 200 | 0,03 s | 32 Ko |
| `/races/<course 1>` | 200 | 0,07 s | 37 Ko |
| `/jockeys/advanced` | 200 | 0,54 s | 71 Ko |
| `/rating` | 200 | 0,02 s | 43 Ko |
| `/mentions-legales` | 200 | 0,05 s | 41 Ko |
| `/dashboard` | 401 | 0,09 s | 31 Ko |
| `/admin`, `/member`, `/reglementation` | 302 | < 0,01 s | 0 |
| `/races`, `/page-inexistante` | 404 | 0,02 à 0,67 s | 30 Ko |
| `/courses` | 400 | 0,01 s | 37 o |
| `/api/dashboard/stats` | 200 | 0,08 s | 127 o |

Les captures mobile (390 px) et bureau (1440 px) des parcours principaux sont rangées hors du dépôt,
avec la sauvegarde, dans les fichiers du projet (`tjc-etape02-reference/`).
