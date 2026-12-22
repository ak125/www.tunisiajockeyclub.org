# Reconstruction et restauration

> Document d'étape, conservé pour l'historique. Depuis l'étape M5, NestJS, Prisma,
> PostgreSQL et Redis sont retirés : les commandes et fichiers qui les citent ici
> n'existent plus. État actuel : `docs/DEMARRAGE.md` et `docs/EXPLOITATION.md`.

Étape 01 de la migration vers le socle technique commun (décembre 2026).

## Ce qui a changé

- **Plus de déploiement automatique.** Le job `deploy` de la CI et le workflow `build.yml` ont été retirés.
  Le job lançait `docker system prune --all --volumes --force` sur le serveur, ce qui peut effacer les volumes de données,
  et `build.yml` publiait l'image `massdoc/nestjs-remix-monorepo`, qui appartient au template d'origine.
  La CI ne fait plus que valider : installation, génération Prisma, build, lint et typecheck. Elle n'utilise aucun secret.
- **Plus de migration au démarrage.** le démarrage ne lance plus `prisma migrate deploy` (l'ancien `backend/start.sh` a été supprimé ; la migration est un service Docker à part).
  Les migrations se lancent à la main, après une sauvegarde.
- **Plus aucune clé dans le code.** (Depuis, tout le code Supabase a été retiré : le projet est supprimé et la base est PostgreSQL via Prisma.)
  Le mot de passe Redis en commentaire des fichiers `docker-compose` est remplacé par `${REDIS_PASSWORD}`.
  Les anciennes valeurs restent dans l'historique Git : le projet Supabase concerné doit être supprimé.
- **La route publique `POST /api/auth/users-sample` est supprimée.** Elle renvoyait les e-mails des derniers comptes.
- **La page d'accueil compile à nouveau.** `frontend/app/routes/_index.tsx` contenait un reste de fusion
  qui empêchait `npm run build` de passer.

## Reconstruire l'application sur une machine vierge

```sh
npm ci
(cd backend && npx prisma generate)
npm run build
```

Résultat vérifié le 18/12/2026 avec Node 22 : le build passe. Lint et typecheck échouent encore
(1009 erreurs ESLint côté backend, 139 erreurs TypeScript côté frontend) ; ils seront traités à l'étape 03.

## Sauvegarde des données Supabase

Les données ont été exportées le 18/12/2026, avant la suppression du projet Supabase.
La sauvegarde est rangée **hors du dépôt**, dans les fichiers du projet Claude (`tjc-backup-20261218/`),
parce qu'elle contient des données personnelles. Ne la commitez jamais.

Contenu : 14 tables, dont 10 non vides (311 lignes), et les empreintes md5 de chaque table calculées sur Supabase.

### Restaurer

```sh
docker compose --env-file .env.docker -f docker-compose.yml -f docker-compose.dev.yml up -d postgres
export PGHOST=127.0.0.1 PGUSER=tjc PGPASSWORD=... 
cd tjc-backup-20261218
DB=tjc ./restore.sh
```

`restore.sh` recrée le schéma, charge les données dans l'ordre des clés étrangères, puis affiche les empreintes.
Elles doivent être identiques à celles de `checksums-source.txt`. Un essai complet dans PostgreSQL 16
le 18/12/2026 a donné les 10 mêmes empreintes.

## Écarts connus entre Prisma et la base réelle

Le schéma Prisma (16 modèles) ne correspond pas à la base Supabase (14 tables en snake_case, identifiants uuid,
pas de table de ratings : la note est dans `horses.current_rating`). La seule migration Prisma ne crée que
`User` et `Session`. **Ne lancez pas `prisma migrate deploy` sur la base restaurée.**
Le schéma de référence est `schema.sql` de la sauvegarde, jusqu'à la migration des données (étape 04).

À noter aussi : sur Supabase, la sécurité au niveau des lignes (RLS) était désactivée sur toutes les tables.
Avec la clé `anon` publiée dans le dépôt, toutes les données étaient lisibles et modifiables.
