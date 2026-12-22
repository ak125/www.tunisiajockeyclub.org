# Démarrer Tunisia Jockey Club depuis zéro

Ce guide permet à une seconde personne d'installer, construire, démarrer et
vérifier le site sur sa machine, sans toucher à aucun service partagé.

Depuis l'étape M5, le site n'a plus de base locale, de Redis ni de NestJS :
un petit serveur Express (`backend/src/serveur.ts`) sert les pages React
Router, et toutes les données et les sessions sont dans Convex.

## Prérequis

| Outil | Version | Remarque |
|---|---|---|
| Node.js | 24 LTS (`.nvmrc`) | Le Dockerfile utilise la même version (`node:24-bookworm-slim`). |
| npm | 10 ou 11 | Installé avec Node. |
| Docker | 24 ou plus | Seulement pour le Convex local (profil `convex-local`). |

## 1. Installer et construire

```sh
export TURBO_TELEMETRY_DISABLED=1
npm ci
npm run build
```

## 2. Un Convex de développement

Deux possibilités, au choix :

- **Convex local (hors ligne, recommandé pour tester).** Il tourne dans
  Docker, avec des données fictives :

  ```sh
  cp .env.docker.example .env.docker   # CONVEX_URL=http://127.0.0.1:3210, CONVEX_INSTANCE_SECRET=$(openssl rand -hex 32)
  docker compose --env-file .env.docker --profile convex-local up -d --wait convex
  cle=$(docker compose --env-file .env.docker exec -T convex ./generate_admin_key.sh | tail -n 1)
  cd packages/convex
  export CONVEX_SELF_HOSTED_URL=http://127.0.0.1:3210 CONVEX_SELF_HOSTED_ADMIN_KEY="$cle"
  npx convex deploy --yes
  npx convex run demo:remplir
  npx convex run demo:comptesRecette '{"motDePasse":"<mot de passe local>"}'
  ```

- **Votre propre déploiement Convex de développement** (`npx convex dev`
  dans `packages/convex`, compte Convex gratuit). Ne jamais pointer un poste
  de développement vers le déploiement de production.

`demo:remplir` charge des données **fictives** et toujours identiques, dont
tous les noms commencent par « TEST ». `demo:comptesRecette` crée les comptes
`test-membre`, `test-operateur` et `test-administrateur`.

## 3. Démarrer et vérifier

Créez `backend/.env` (jamais commité, modèle : `.env.example`) avec au moins
`CONVEX_URL`, puis :

```sh
cd backend && node dist/main     # http://localhost:3000
```

Contrôles attendus sur les données fictives :

| Requête | Attendu |
|---|---|
| `GET /api/monitoring/live` | 200 |
| `GET /api/monitoring/ready` | 200 si Convex répond, 503 sinon |
| `GET /` | 200 |
| `GET /races/00000000-0000-4000-8006-000000000001` | 200 |
| `GET /dashboard` | 302 vers la connexion |

La matrice complète se lance avec `RECETTE_MOT_DE_PASSE=<mot de passe local> scripts/recette.sh`.

**Limites de requêtes** (par adresse IP) : 20 tentatives de connexion par
15 minutes, 120 écritures et 600 lectures par minute. Voir `docs/DROITS.md`.

## Historique : défauts de départ relevés à l'étape 02

Constatés le 18/12/2026 sur la base de démonstration, en local. Ils ne sont **pas** corrigés ici,
sauf mention contraire, et seront traités dans les étapes suivantes.

| # | Défaut | Preuve | Gravité |
|---|---|---|---|
| D1 | Le limiteur « auth » s'applique à toutes les routes : 5 requêtes par IP et par 15 minutes en production | 5ᵉ requête sur `/mentions-legales` : 429 | Corrigé à l'étape 05 (limite réservée aux POST de connexion) |
| D2 | La fiche course n'affiche pas la course demandée mais « Course Mock 1 » après une erreur Prisma | `/races/<course 1>` : 200 avec données fictives ; `PrismaClientValidationError` dans les journaux | Corrigé à l'étape 05 (requête Prisma réparée, plus de données fictives) |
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
