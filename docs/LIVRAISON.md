# Dossier de livraison (étape 09, mis à jour à l'étape M5)

Ce dossier s'arrête avant la production : aucun mandat de mise en ligne n'a
été donné. Il dit ce qui est prouvé, ce qui ne l'est pas, et ce qu'il faut
pour basculer.

## 1. Candidat figé

| Élément | Valeur |
|---|---|
| Code | `main` après la fusion de l'étape M5. Le SHA de référence est celui de ce commit ; sa CI est la preuve rattachée. |
| Image | Construite par la CI « Docker » à ce SHA (`tjc-app:<sha>`, empreinte inscrite dans le résumé du job). Aucune image publiée dans un registre : la publication est un mandat à part. |
| Données | Convex uniquement (`packages/convex/convex/schema.ts`), déployé par `npx convex deploy`. Plus de base locale ni de migration. |
| Runtime | Node 24 (image `node:24-bookworm-slim` épinglée) et un déploiement Convex. |
| Configuration non sensible | `NODE_ENV=production`, `PORT=3000`, `CONVEX_URL` (déploiement Convex), `SITE_URL` (adresse publique). |
| Secrets (noms seulement) | Aucun sur l'hôte du site. La clé de déploiement Convex de production ne sert qu'au déploiement des fonctions, jamais dans Git ni sur l'hôte. |
| Règles métier | Valeur handicap en kilos (barème France Galop), calculée et publiée à l'officialisation (`docs/RATINGS.md`), à valider par le club. |

## 2. Recette

Outils :

- `scripts/recette.sh` : contrôles HTTP sur les données fictives du Convex de
  test (`demo:remplir`). Demande les comptes `test-*`, donc inutilisable
  contre la production.
- `scripts/repetition-bascule.sh` : bascule d'image, correction fictive
  saisie par l'administration, retour à l'image précédente, et vérification
  que la correction est conservée, sur une pile isolée.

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
| Résultats (non-partant, correction, annulation, ex æquo) | Évolution proposée | Modèle et saisie Convex, tests (PR #6, M2) | Saisie et pages publiques sur Convex (M2, M3) ; à valider par le club |
| Ratings | Vérifié en partie | Calcul par un admin 201, refusé à un membre 403 ; lecture refusée sans compte (401) et à un membre (403) (recette) ; 5 calculs simultanés sur 2 chevaux : 1 seul rating courant chacun (local) ; panne entre deux écritures : rien d'écrit (test) | Formule non validée par le club ; conversions internationales indicatives |
| Administration | Vérifié | Membre refusé en 403 sur l'administration, l'API de suivi et le calcul (recette) ; 28 tests de droits | |
| Espace membre | Vérifié | Connexion, déconnexion, session révoquée refusée en 401, écriture depuis une origine étrangère refusée (recette) | Expiration de session et deux comptes simultanés non joués |
| Exports et statistiques | Hors périmètre | | Aucun export public dans ce lot |
| Panne de service | Vérifié | Convex coupé : `ready` 503, pages 503 et « momentanément indisponible », retour à 200 sans redémarrage (CI) | Réponse lente non simulée |
| Navigation et référencement | Vérifié en partie | Nouvelle coque (PR #15) : 7 pages publiques à 390 px et 1440 px sans débordement et sans erreur dans le navigateur (local) ; anciennes adresses `/courses/*` redirigées | Clavier et lecteur d'écran non testés. Pages publiques à données inventées retirées (PR #16, `docs/PAGES.md`) ; exploration de toutes les pages liées depuis l'accueil : aucune erreur, aucun lien cassé |
| Exploitation | Vérifié | Répétition complète (ci-dessous), local et CI | Hôte cible pas encore choisi |

## 3. Répétition chronométrée

Depuis l'étape M5, le serveur ne garde aucune donnée : basculer et revenir en
arrière ne font que changer d'image, et la CI « Docker » prouve à chaque PR
qu'une correction saisie après la bascule est conservée après le retour. Le
tableau ci-dessous est la répétition historique de l'étape 09, quand les
données étaient encore dans PostgreSQL.

### Historique : répétition de l'étape 09 (PostgreSQL, local, données fictives)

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
| Ratings | **Prêt sous conditions** | Barème France Galop, publié à l'officialisation (décision de Fafa) ; à faire valider par le club |
| Données Convex | **Toutes les données dans Convex (M1 à M5)** | Déploiement de développement automatique depuis `main`, données TEST ; transfert répété sans écart (interruption, reprise, rapprochement). Restent pour M6 : export planifié et restauration d'essai, déploiement de production, import des données réelles |
| Production | **Pas de mandat** | Ce dossier s'arrête ici |

Préalables à une bascule du site public (détail et recommandations : `docs/MISE-EN-LIGNE.md`) :

1. Mentions légales : identification du club, responsable de publication, contact et hébergeur (`/mentions-legales` les signale « à fournir »).
2. Compte d'hébergement (recommandation : VM Oracle Cloud Always Free, `docs/DOCKER.md`) et DNS du `.com`.
3. Export Convex quotidien configuré (clé de production et clé de chiffrement) ; la restauration d'essai est prouvée en CI à chaque PR.
4. Validation par le club du barème de rating (`docs/RATINGS.md`).

## 5. Procédure pour l'opérateur habilité

À n'exécuter qu'avec un mandat écrit, après l'étape M6 (déploiement Convex de
production rempli et sauvegardé). Chaque étape a un seuil d'arrêt et une
action inverse.

| # | Action | Résultat attendu | Arrêt si | Action inverse |
|---|---|---|---|---|
| 0 | Préconditions : hôte Linux avec Docker et Compose v2, reverse proxy HTTPS devant `127.0.0.1:3000`, DNS du `.com` pointant sur l'hôte, déploiement Convex de production prêt et exporté | Tout est coché | Un point manque | Aucune |
| 1 | `git clone` puis `git checkout <SHA figé>` ; `cp .env.docker.example .env.docker`, `CONVEX_URL` et `SITE_URL` remplis | Fichier `.env.docker` en `600`, hors Git | SHA différent de celui de la CI verte | Supprimer le clone |
| 2 | `docker compose --env-file .env.docker build` puis noter `docker image inspect tjc-app:local --format '{{.Id}}'` | Image construite | Échec de build | Aucune |
| 3 | `up -d app`, puis `curl -fsS https://<domaine>/api/monitoring/ready` | 200 en moins de 60 s | Pas 200 en 2 min | `stop app` |
| 4 | Contrôles publics : accueil, `/courses`, une fiche course, `/login` ; `/admin` sans session renvoie vers la connexion | Pages lisibles, aucun chiffre inventé | Un écart | `stop app`, puis analyse |
| 5 | Planifier l'export Convex et la sonde externe (`docs/EXPLOITATION.md`) | Premier export planifié réussi | Échec | Corriger avant d'ouvrir les écritures |

Retour arrière après une bascule réelle : relancer l'image précédente par son
empreinte (`TJC_IMAGE=…@sha256:… docker compose --env-file .env.docker up -d app`).
Les données ne bougent pas. Ne jamais restaurer un ancien export par-dessus
les données courantes sans rapprochement.

## 6. Preuves manquantes

- Parcours navigateur sur mobile réel et au clavier.
- Expiration de session, deux comptes connectés en même temps.
- Réponse lente de Convex (seule la coupure franche est simulée).
- Premier export réel de la production et son déchiffrement (attend la configuration).
- Répétition entre deux versions différentes de l'image.
- Observation d'un environnement de préproduction ou de production : aucun n'existe.
