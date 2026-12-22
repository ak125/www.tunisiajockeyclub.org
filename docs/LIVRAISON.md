# Dossier de livraison (étape 09)

Ce dossier s'arrête avant la production : aucun mandat de mise en ligne n'a
été donné. Il dit ce qui est prouvé, ce qui ne l'est pas, et ce qu'il faut
pour basculer.

## 1. Candidat figé

| Élément | Valeur |
|---|---|
| Code | Pile de PR #2 à #14, fusionnée dans l'ordre. Le SHA de référence sera celui de `main` après la dernière fusion ; la CI de ce commit est la preuve rattachée. |
| Image | Construite par la CI « Docker » à ce SHA (`tjc-app:<sha>`, empreinte inscrite dans le résumé du job). Aucune image publiée dans un registre : la publication est un mandat à part. |
| Schéma | 4 migrations Prisma : `0_init` (16 tables métier), `1_saisie_arrivees` (ex æquo, historique des arrivées : 17 tables métier + `_prisma_migrations`), `2_noms_personnes` (nom propre aux jockeys, entraîneurs et propriétaires) et `3_comptes` (mot de passe provisoire, sessions fermées au changement, historique des comptes : 18 tables métier). |
| Runtime | Node 24 (image `node:24-bookworm-slim` épinglée), PostgreSQL 17, Redis 7. |
| Configuration non sensible | `NODE_ENV=production`, `PORT=3000`, `SAUVEGARDE_ETAT_FICHIER=/sauvegardes/etat.json`, `CONVEX_URL` (déploiement Convex), seuils de supervision par défaut (`docs/EXPLOITATION.md`). |
| Secrets (noms seulement) | `POSTGRES_PASSWORD`, `REDIS_PASSWORD`, `SESSION_SECRET`, `DATABASE_ENCRYPTION_KEY`, à générer sur l'hôte cible, jamais dans Git. |
| Règles métier | Formule de rating de l'ancien site, reprise dans Convex et publiée à l'officialisation (`docs/RATINGS.md`), non validée par le club. |

## 2. Recette

Outils :

- `scripts/recette.sh` : 78 contrôles HTTP sur les données fictives
  `backend/prisma/fixtures/demo.sql`. Refuse de tourner sans les comptes
  `*.test`, donc inutilisable contre la production.
- `scripts/repetition-bascule.sh` : sauvegarde, bascule d'image, correction
  fictive, retour arrière avec restauration et rapprochement, sur une pile
  isolée. Refuse une base qui contient un compte réel.

Les deux tournent dans la CI « Docker » à chaque PR (étape « Recette et
répétition de bascule »), sur une machine GitHub neuve.

### Défauts trouvés par la recette et corrigés dans ce lot

| Défaut | Effet | Correction |
|---|---|---|
| Limite de 10 requêtes par seconde et par adresse IP | Un visiteur seul recevait des 429 en ouvrant quelques pages ; tous les mobiles derrière une même adresse d'opérateur aussi | Limites séparées : 600 lectures et 120 écritures par minute, 20 tentatives de connexion par 15 minutes (`docs/DROITS.md`) |
| `/dashboard` sans session répondait 401 avec une page vide | Pas de renvoi vers la connexion | Renvoi vers `/login?redirectTo=/dashboard` ; route en double supprimée |
| Dates de départ des courses à `null` dans l'API | Aucune date affichée | Date et heure recomposées en heure de Tunis, testées |
| `/courses`, `/courses/:id`, `/courses/search` en erreur 400 (fichiers vides) alors que « Courses » est le lien principal | Lien cassé sur tout le site | Vraie liste (filtre, pagination, panne annoncée) ; anciennes adresses redirigées en 301 |
| Accueil : chiffres écrits en dur (« Revenus 2024 : 4.8M DT », « +15 % »…) | Faux chiffres présentés comme réels | Chiffres calculés en base (`/api/courses/chiffres`) ; revenus, tendances et « Elite » retirés ; dotation affichée seulement si elle est renseignée |
| Accueil : résultats jamais affichés (filtre sur `finished`, l'API renvoie `completed`) | Section résultats toujours vide | Les deux statuts sont acceptés |
| Rating : trois écritures séparées, erreur avalée | Classement incohérent possible, « succès » annoncé après un échec | Une transaction avec verrou sur le cheval ; l'erreur remonte |

### Matrice métier

État : **vérifié** (preuve citée), **à vérifier**, **évolution proposée**,
**hors périmètre**. « Local » = pile Docker isolée sur l'environnement de
travail ; « CI » = CI « Docker » de la PR.

| Parcours | État | Preuve | Limite |
|---|---|---|---|
| Accueil et calendrier | Vérifié en partie | Accueil 200, aucun chiffre inventé, chiffres de l'API (recette, local et CI) | Calendrier, journée sans course et filtres de date non joués. Le texte « plus de 135 ans » de l'accueil n'est pas sourcé |
| Course | Vérifié | Même course « TEST Prix Un » en HTML et en API, 404 pour une course absente, liste et filtre (recette) | Partants et résultats vérifiés sur 2 courses fictives seulement |
| Chevaux et entourage | Vérifié | Fiches cheval et jockey 200, sans e-mail (recette) ; profils sans contact (tests PR #11) | Propriétaires : pas de fiche publique |
| Résultats (non-partant, correction, annulation, ex æquo) | Évolution proposée | Modèle et saisie Convex, tests (PR #6, M2) | Saisie de l'espace privé sur Convex depuis M2 ; pages publiques encore en PostgreSQL jusqu'à M3 ; à valider par le club |
| Ratings | Vérifié en partie | Calcul par un admin 201, refusé à un membre 403 ; lecture refusée sans compte (401) et à un membre (403) (recette) ; 5 calculs simultanés sur 2 chevaux : 1 seul rating courant chacun (local) ; panne entre deux écritures : rien d'écrit (test) | Formule non validée par le club ; conversions internationales indicatives |
| Administration | Vérifié | Membre refusé en 403 sur l'administration, l'API de suivi et le calcul (recette) ; 28 tests de droits | |
| Espace membre | Vérifié | Connexion, déconnexion, session révoquée refusée en 401, écriture depuis une origine étrangère refusée (recette) | Expiration de session et deux comptes simultanés non joués |
| Exports et statistiques | Hors périmètre | | Aucun export public dans ce lot |
| Panne de service | Vérifié | Base coupée : 503 et « momentanément indisponible », retour à 200 (CI) ; Redis coupé (local, étape 08) | Réponse lente non simulée |
| Navigation et référencement | Vérifié en partie | Nouvelle coque (PR #15) : 7 pages publiques à 390 px et 1440 px sans débordement et sans erreur dans le navigateur (local) ; anciennes adresses `/courses/*` redirigées | Clavier et lecteur d'écran non testés. Pages publiques à données inventées retirées (PR #16, `docs/PAGES.md`) ; exploration de toutes les pages liées depuis l'accueil : aucune erreur, aucun lien cassé |
| Exploitation | Vérifié | Répétition complète (ci-dessous), local et CI | Hôte cible pas encore choisi |

## 3. Répétition chronométrée (local, pile isolée, données fictives)

| Étape | Résultat | Durée |
|---|---|---|
| Recette sur la version en place | 78/78 | |
| Sauvegarde D0 | Réussie, vérifiable par `sauvegarde verifier` | 1 s |
| Bascule d'image | Prête en 2 s, recette 78/78 | 2 s d'indisponibilité |
| Correction fictive après bascule | 1 arrivée modifiée, 1 ligne d'historique ajoutée | |
| Retour arrière | Écritures suspendues, D0 restaurée dans une base neuve, 2 lignes rapprochées, 18 tables identiques à la base courante, ancienne base conservée sous un autre nom | 16 s d’écritures suspendues |
| Après retour | Recette 78/78, correction retrouvée 2/2 | |

Limite : les images « précédente » et « candidate » sont la même image. Il
n'existe pas encore de version en production à laquelle revenir ; la
répétition prouve la procédure et la reprise des données, pas la
compatibilité entre deux versions différentes.

## 4. Décision par périmètre

| Périmètre | Décision | Raison |
|---|---|---|
| Code, image et procédures | **Prêt pour une préproduction** | Recette et répétition vertes, CI bloquante |
| Site public | **Prêt sous conditions** | Pages publiques réelles uniquement (PR #15 et #16) ; restent l'hôte, le domaine `.com` et les mentions légales du club |
| Espace membre et administration | **Prêt sous conditions** | « Mon espace », saisie des courses et des arrivées, chevaux, personnes et hippodromes, gestion des comptes (PR #17 à #20) |
| Ratings | **Prêt sous conditions** | Calcul de l'ancien site, publié à l'officialisation (décision de Fafa) ; barème à faire valider par le club |
| Données Convex | **Développement en service, migration complète engagée** | Déploiement de développement automatique depuis `main`, données TEST ; transfert répété sans écart (interruption, reprise, rapprochement) ; cible Convex First sans PostgreSQL ni Redis, étapes M1 à M6 (`docs/MODELE-DONNEES.md`) ; M1 et M2 : comptes, sessions, saisie et administration dans Convex, vérifiés en CI contre un Convex local |
| Production | **Pas de mandat** | Ce dossier s'arrête ici |

Préalables à une bascule du site public :

1. Mentions légales : identification du club, responsable de publication, contact et hébergeur (`/mentions-legales` les signale « à fournir »).
2. Compte d'hébergement (recommandation : VM Oracle Cloud Always Free, `docs/DOCKER.md`) et DNS du `.com`.
3. Copie de sauvegarde hors de l'hôte (un second emplacement, chiffré).
4. Validation par le club du barème de rating (`docs/RATINGS.md`).

## 5. Procédure pour l'opérateur habilité

À n'exécuter qu'avec un mandat écrit. Chaque étape a un seuil d'arrêt et
une action inverse.

| # | Action | Résultat attendu | Arrêt si | Action inverse |
|---|---|---|---|---|
| 0 | Préconditions : hôte Linux avec Docker et Compose v2, reverse proxy HTTPS devant `127.0.0.1:3000`, DNS du `.com` pointant sur l'hôte, sauvegarde hors hôte configurée | Tout est coché | Un point manque | Aucune |
| 1 | `git clone` puis `git checkout <SHA figé>` ; `cp .env.docker.example .env.docker`, secrets générés par `openssl rand -hex 32` | Fichier `.env.docker` en `600`, hors Git | SHA différent de celui de la CI verte | Supprimer le clone |
| 2 | `docker compose --env-file .env.docker build` puis noter `docker image inspect tjc-app:local --format '{{.Id}}'` | Image construite | Échec de build | Aucune |
| 3 | `docker compose --env-file .env.docker up -d postgres redis` | Les deux `healthy` | Non `healthy` en 2 min | `down` (sans `-v`) |
| 4 | Sauvegarde, même sur une base neuve : `--profile sauvegarde run --rm sauvegarde` | `etat.json` avec `"reussie":true` | Échec | Ne pas continuer |
| 5 | Migration : `--profile migration run --rm migration` | « All migrations have been successfully applied » | Toute erreur | Restaurer la sauvegarde de l'étape 4 (`docs/EXPLOITATION.md`) |
| 6 | `up -d app`, puis `curl -fsS https://<domaine>/api/monitoring/ready` | 200 en moins de 60 s | Pas 200 en 2 min | `stop app` |
| 7 | Contrôles publics : accueil, `/courses`, une fiche course, `/login` ; `/admin` sans session renvoie vers la connexion | Pages lisibles, aucun chiffre inventé | Un écart | `stop app`, puis analyse |
| 8 | Planifier la sauvegarde nocturne et la sonde externe (`docs/EXPLOITATION.md`) | Première sauvegarde planifiée réussie | Échec | Corriger avant d'ouvrir les écritures |

Retour arrière après une bascule réelle : suivre l'étape 5 de
`scripts/repetition-bascule.sh` (écritures suspendues, restauration dans une
base neuve, rapprochement ligne à ligne, contrôle d'égalité, ancienne base
conservée). Ne jamais écraser la base courante par une sauvegarde ancienne.

## 6. Preuves manquantes

- Parcours navigateur sur mobile réel et au clavier.
- Expiration de session, deux comptes connectés en même temps.
- Réponse lente de la base (seule la coupure franche est simulée).
- Répétition entre deux versions différentes de l'image.
- Observation d'un environnement de préproduction ou de production : aucun n'existe.
