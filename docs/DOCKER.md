# Docker et hébergement

Depuis l'étape M5, l'image ne contient que le serveur web (Express + React
Router). Aucune base locale, aucun Redis, aucune migration : toutes les
données et les sessions sont dans Convex.

## Démarrer

```sh
cp .env.docker.example .env.docker          # CONVEX_URL, SITE_URL
docker compose --env-file .env.docker up -d app
```

L'application écoute sur `127.0.0.1:3000`. En production, un reverse proxy
HTTPS (Caddy ou Nginx) se place devant.

## Image

| Point | Choix |
|---|---|
| Base | `node:24-bookworm-slim`, figée par empreinte SHA-256 |
| Dépendances | `npm ci` depuis `package-lock.json` ; en production `--omit=dev` |
| Utilisateur | `node` (uid 1000), jamais root ; conteneur en lecture seule, sans capacités |
| Secrets | aucun dans les couches ; `.dockerignore` exclut `.env*`, `.git`, sauvegardes, `node_modules` |
| Santé | `HEALTHCHECK` sur `/api/monitoring/live` ; `/api/monitoring/ready` vérifie que Convex répond (503 sinon) |
| Arrêt | SIGTERM : le serveur finit les requêtes en cours puis s'arrête |
| Démarrage | refusé en production sans `CONVEX_URL` |

Derrière un proxy d'entreprise à certificat maison :
`docker build --secret id=ca_proxy,src=ca.pem .` (le certificat n'entre pas dans l'image).

## Preuves (CI « Docker », sur une machine GitHub indépendante)

Le workflow `.github/workflows/docker.yml` construit l'image, démarre un
Convex local avec des données fictives, puis vérifie :

1. pages publiques (200), course inconnue (404), espace privé fermé sans session ;
2. plus aucune API NestJS (`/api/...` répond 404) ;
3. parcours navigateur : accessibilité, clavier, mobile ;
4. journaux JSON corrélés, sans adresse e-mail ;
5. redémarrage de l'application sans perte ;
6. Convex arrêté : `ready`, la fiche course et la liste répondent 503, puis 200 au retour ;
7. recette complète, bascule vers l'image candidate, correction saisie, retour
   à l'image précédente : la correction est conservée ;
8. arrêt propre en moins de 15 s ;
9. nettoyage limité à ce projet (`compose down -v`), jamais de `prune` global.

Retour à l'image précédente : chaque image est identifiée par le SHA du commit
(`tjc-app:<sha>`) et son empreinte. Revenir en arrière =
`TJC_IMAGE=tjc-app:<sha-précédent> docker compose --env-file .env.docker up -d app`.
Les données, dans Convex, ne bougent pas.

## Convex local (CI et développement hors ligne)

Le profil `convex-local` ajoute un backend Convex auto-hébergé (`convex`,
port local 3210, volume `tjc_convex`) :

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
la recette et les tests navigateur. En production, `CONVEX_URL` pointe vers
le déploiement Convex hébergé et ce service n'est pas lancé.

## Hébergement : comparatif (plans gratuits, vérifié le 18 décembre 2026, mis à jour à l'étape M5)

| Option | Coût | Limites du gratuit | Sauvegardes | Administration | Verdict |
|---|---|---|---|---|---|
| **Oracle Cloud Always Free** (VM Arm) + cette image | 0 € | 2 OCPU et 12 Go de RAM, 200 Go de disque ; une VM jugée inactive 7 jours (CPU, réseau et mémoire < 20 %) peut être récupérée | sans objet : le serveur ne garde aucune donnée | système, mises à jour, HTTPS à gérer | **Recommandé** : toujours allumé, sans expiration |
| Render (web) | 0 € | service endormi après 15 min (≈ 1 min de réveil) | sans objet | faible | Possible pour une démo ; le réveil lent pénalise les visiteurs |
| Convex (plan gratuit) | 0 € | voir docs/MODELE-DONNEES.md | pas de sauvegarde automatique : export à planifier (étape M6) | faible | Toutes les données du site |

Points à confirmer avec Fafa avant la mise en ligne : l'hébergement actuel (l'ancien
workflow déployait par SSH sur un serveur non documenté), le nom de domaine (.com
uniquement) et le compte Oracle (création à faire par Fafa).

Sources : [Oracle Always Free](https://docs.oracle.com/en-us/iaas/Content/FreeTier/resourceref.htm),
[Render free](https://render.com/docs/free).

## Variantes Compose retirées

| Fichier | Ce qu'il faisait | Pourquoi retiré |
|---|---|---|
| `docker-compose.prod.yml` | image `massdoc/nestjs-remix-monorepo` du modèle d'origine, Redis sans mot de passe, port 3000 public | image qui n'est pas la nôtre ; remplacé par `docker-compose.yml` |
| `docker-compose.redis.yml` | Redis seul, port public | plus de Redis depuis l'étape M5 |
| `docker-compose.db.yml` | PostgreSQL seul (étape 01) | plus de PostgreSQL depuis l'étape M5 |
| `docker-compose.dev.yml` | publiait PostgreSQL et Redis en local | plus de PostgreSQL ni de Redis depuis l'étape M5 |
| `redis.conf`, `cache/dump.rdb` | configuration et copie de données Redis commitées | une copie de sessions n'a rien à faire dans un dépôt public |

Aucun workflow ni script actif ne les utilisait (le déploiement automatique a été retiré à l'étape 01).
