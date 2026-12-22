# Étape 06 : Docker et hébergement

## Démarrer la pile

```sh
cp .env.docker.example .env.docker          # remplir les 4 secrets (openssl rand -hex 32)
docker compose --env-file .env.docker up -d postgres redis
docker compose --env-file .env.docker --profile migration run --rm migration   # après une sauvegarde
docker compose --env-file .env.docker up -d app
```

L'application écoute sur `127.0.0.1:3000`. En production, un reverse proxy HTTPS
(Caddy ou Nginx) se place devant ; PostgreSQL et Redis ne sont jamais publiés.

Développement hors Docker (backend et frontend lancés avec npm) :
`docker compose --env-file .env.docker -f docker-compose.yml -f docker-compose.dev.yml up -d postgres redis`
publie PostgreSQL (5432) et Redis (6379) sur 127.0.0.1 seulement.

## Image

| Point | Choix |
|---|---|
| Base | `node:24-bookworm-slim`, figée par empreinte SHA-256 |
| Dépendances | `npm ci` depuis `package-lock.json` ; en production `--omit=dev` |
| Utilisateur | `node` (uid 1000), jamais root ; conteneur en lecture seule, sans capacités |
| Secrets | aucun dans les couches ; `.dockerignore` exclut `.env*`, `.git`, sauvegardes, `node_modules` |
| Prisma | client généré au build ; OpenSSL installé ; le CLI n'est que dans l'image `migration` |
| Santé | `HEALTHCHECK` sur `/api/monitoring/live` ; `/api/monitoring/ready` vérifie la base (503 sinon) |
| Arrêt | SIGTERM géré par Nest (`enableShutdownHooks`) : Prisma et Redis fermés proprement |
| Migration | image séparée (`--target migration`), lancée à la main ; **le démarrage ne touche jamais au schéma** |

Derrière un proxy d'entreprise à certificat maison :
`docker build --secret id=ca_proxy,src=ca.pem .` (le certificat n'entre pas dans l'image).

## Redis : sessions seulement

Redis ne sert qu'aux sessions de connexion (pas de cache métier ni de classement).
Il est protégé par mot de passe, limité à 128 Mo, et persiste en AOF pour que les
visiteurs connectés le restent après un redémarrage. Si Redis tombe, les pages
publiques continuent de répondre ; seules les sessions sont touchées.

## Preuves (CI « Docker », sur une machine GitHub indépendante)

Le workflow `.github/workflows/docker.yml` construit l'image, puis vérifie :

1. pile démarrée sur un réseau isolé, migration lancée à part ;
2. `/`, fiche course (200), course inconnue (404), résumé admin, santé ;
3. redémarrage de l'application : la table `_prisma_migrations` ne change pas ;
4. base arrêtée : `ready` et la fiche course répondent 503, puis 200 au retour ;
5. arrêt propre en moins de 15 s ;
6. nettoyage limité à ce projet (`compose down -v`), jamais de `prune` global.

Retour à l'image précédente : chaque image est identifiée par le SHA du commit
(`tjc-app:<sha>`) et son empreinte. Revenir en arrière =
`TJC_IMAGE=tjc-app:<sha-précédent> docker compose --env-file .env.docker up -d app`,
sans migration. Vérifié en local : bascule vers l'image précédente puis retour,
santé « healthy » à chaque fois, aucune migration rejouée.

## Variantes Compose retirées

| Fichier | Ce qu'il faisait | Pourquoi retiré |
|---|---|---|
| `docker-compose.prod.yml` | image `massdoc/nestjs-remix-monorepo` du modèle d'origine, Redis sans mot de passe, port 3000 public | image qui n'est pas la nôtre ; remplacé par `docker-compose.yml` |
| `docker-compose.redis.yml` | Redis seul, port public | couvert par `docker-compose.dev.yml` |
| `docker-compose.db.yml` | PostgreSQL seul (étape 01) | couvert par `docker-compose.yml` + `docker-compose.dev.yml` |
| `redis.conf`, `cache/dump.rdb` | configuration et copie de données Redis commitées | une copie de sessions n'a rien à faire dans un dépôt public |

Aucun workflow ni script actif ne les utilisait (le déploiement automatique a été retiré à l'étape 01).

## Hébergement : comparatif (plans gratuits, vérifié le 18 décembre 2026)

| Option | Coût | Limites du gratuit | Sauvegardes | Administration | Verdict |
|---|---|---|---|---|---|
| **Oracle Cloud Always Free** (VM Arm) + cette pile Compose | 0 € | 2 OCPU et 12 Go de RAM, 200 Go de disque ; une VM jugée inactive 7 jours (CPU, réseau et mémoire < 20 %) peut être récupérée | 5 sauvegardes de volume ; à compléter par `pg_dump` chiffré hors de la VM | système, mises à jour, HTTPS à gérer | **Recommandé** : seule option gratuite qui fait tourner toute la pile sans expiration |
| Render (web) + Postgres Render | 0 € | service endormi après 15 min (≈ 1 min de réveil) ; **base supprimée 30 jours** après création ; Redis sans persistance | aucune | faible | Écarté : la base expire |
| Render (web) + Neon (Postgres) | 0 € | Render : mise en veille ; Neon : 1 Go, 100 h de calcul par mois, restauration 6 h | 1 instantané manuel | faible | Possible pour une démo, pas pour des données officielles |
| Convex (plan gratuit, étape 04) | 0 € | voir docs/MODELE-DONNEES.md | pas de sauvegarde quotidienne : export hebdomadaire à prévoir | faible | Cible pour les données ; l'application reste à héberger |

Points à confirmer avec Fafa avant la mise en ligne : l'hébergement actuel (l'ancien
workflow déployait par SSH sur un serveur non documenté), le nom de domaine (.com
uniquement) et le compte Oracle (création à faire par Fafa).

Sources : [Oracle Always Free](https://docs.oracle.com/en-us/iaas/Content/FreeTier/resourceref.htm),
[Render free](https://render.com/docs/free), [Neon Free plan](https://neon.com/docs/introduction/free-plan).

## Convex (depuis l'étape M2)

L'espace privé lit et écrit dans Convex : l'application exige `CONVEX_URL`.

- **Développement et production** : `CONVEX_URL` pointe vers le déploiement
  Convex (`https://<nom>.convex.cloud`).
- **Pile locale et CI** : le profil `convex-local` ajoute un backend Convex
  auto-hébergé (`convex`, port local 3210, volume `tjc_convex`) :

  ```sh
  COMPOSE_PROFILES=convex-local docker compose --env-file .env.docker up -d --wait convex
  docker compose exec convex ./generate_admin_key.sh   # clé d'administration, à ne pas publier
  cd packages/convex
  CONVEX_SELF_HOSTED_URL=http://127.0.0.1:3210 CONVEX_SELF_HOSTED_ADMIN_KEY=<clé> npx convex deploy
  CONVEX_SELF_HOSTED_URL=... CONVEX_SELF_HOSTED_ADMIN_KEY=... npx convex run demo:remplir
  ```

  Puis `CONVEX_URL=http://convex:3210` dans `.env.docker`. Le workflow
  « Docker » fait exactement cela, crée les comptes fictifs `test-*`
  (`demo:comptesRecette`, refusé si la base contient un vrai compte) et lance
  la recette et les tests navigateur.
