# Tunisia Jockey Club

Site et outils de gestion des courses hippiques du Tunisia Jockey Club :
programme et résultats publics, fiches des chevaux, jockeys et entraîneurs,
et un espace privé pour saisir les courses, les arrivées, les fiches et les
comptes. Ce n'est pas un site de paris.

## Technique

| Partie | Choix |
|---|---|
| Monorepo | npm workspaces + Turborepo, Node 24 (`.nvmrc`) |
| Serveur | NestJS 10, qui sert aussi le frontend |
| Frontend | React Router 7 (rendu serveur), React 18, Tailwind |
| Données | PostgreSQL 17 via Prisma 6 ; sessions dans Redis 7 |
| Convex | `packages/convex` : nouveau modèle de données, en préparation |
| Exploitation | Image Docker unique, `docker-compose.yml` (application, PostgreSQL, Redis, migration, sauvegarde) |

## Commencer

- Installer et lancer en local : [`docs/DEMARRAGE.md`](docs/DEMARRAGE.md)
- Docker, hébergement : [`docs/DOCKER.md`](docs/DOCKER.md)
- Exploitation, sauvegardes, supervision : [`docs/EXPLOITATION.md`](docs/EXPLOITATION.md)
- Mise en production et retour arrière : [`docs/LIVRAISON.md`](docs/LIVRAISON.md)

## Fonctionnement

- Pages et leurs sources de données : [`docs/PAGES.md`](docs/PAGES.md). Une page
  affiche des données de la base ou n'existe pas : rien d'inventé.
- Rôles et droits (membre, opérateur, administrateur) : [`docs/DROITS.md`](docs/DROITS.md)
- Comptes et mots de passe : [`docs/COMPTES.md`](docs/COMPTES.md)
- Saisie des courses, partants et arrivées : [`docs/SAISIE-COURSES.md`](docs/SAISIE-COURSES.md)
- Chevaux, personnes et hippodromes : [`docs/REFERENTIELS.md`](docs/REFERENTIELS.md)
- Nouveau modèle de données (Convex) : [`docs/MODELE-DONNEES.md`](docs/MODELE-DONNEES.md)

## Vérifier

```sh
npm run typecheck && npm run lint && npm test
cd backend && DATABASE_URL=… npm run test:base   # tests sur une vraie base migrée
scripts/recette.sh                               # contrôles HTTP sur les données de démonstration
```

La CI (`.github/workflows`) lance ces contrôles, construit l'image et rejoue
une bascule avec retour arrière sur une pile Docker isolée.

Données de démonstration : `backend/prisma/fixtures/demo.sql` (comptes en
`@example.invalid`, préfixe TEST). Aucune donnée réelle dans le dépôt.
