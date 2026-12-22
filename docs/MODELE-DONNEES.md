# Modèle de données Convex (étape 04)

Proposition détaillée et justification :
[TJC, étape 04 : nouveau modèle de données Convex](https://claude.ai/artifact/6g1uZzWSy5L6DZpprZPaKK).
Choix validés pour la phase de développement le 18/12/2026 : une table `personnes`
avec des `licences`, trois rôles (membre, opérateur, administrateur), pas de
tournois ni de cotes. À revoir après les tests.

Le code est dans `packages/convex` (`@fafa/convex`). Depuis l'étape M5, c'est
la seule source de données du site : il n'y a plus de PostgreSQL ni de Redis.

## Contenu

| Fichier | Rôle |
|---|---|
| `convex/schema.ts` | 12 tables, index, validateurs |
| `convex/lib/acces.ts` | Rôle du compte connecté, contrôlé dans chaque fonction qui écrit |
| `convex/lib/formats.ts` | Dates `AAAA-MM-JJ`, heures `HH:MM`, entiers (grammes, mètres, millimes, ms) |
| `convex/courses.ts` | Réunions, courses, partants, arrivée, officialisation, correction tracée |
| `convex/chevaux.ts` | Recherche sans accents, fiche, création |
| `convex/ratings.ts`, `convex/lib/calculRating.ts` | Calcul à l'officialisation (barème France Galop), publication, approbation atomique, historique réservé |
| `convex/importation.ts` | Import rejouable de l'ancienne base, par lots |
| `scripts/importer-sauvegarde.mjs` | Lance l'import vers un déploiement et écrit un rapport |

## Règles vérifiées par les tests

`npm test --workspace @fafa/convex` (21 tests, bloquants en CI) :

- un visiteur ne peut rien écrire, un membre ne saisit pas de course, seul
  l'administrateur approuve un rating ou corrige un résultat officiel ;
- une date impossible (30 février), une heure mal écrite, un poids ou un rating
  décimal sont refusés ;
- un ex æquo est accepté (1, 1, 3), un classement troué est refusé sans rien écrire ;
- après officialisation, la saisie est verrouillée et chaque correction est
  historisée avec l'état avant et après ;
- l'approbation d'un rating remplace l'ancien, met à jour la fiche du cheval,
  et laisse un seul rating approuvé, y compris si elle est rejouée ;
- l'import convertit les décimaux sans virgule flottante, ne reprend ni comptes,
  ni e-mails, ni cotes, et peut être relancé sans créer de doublon.

## Essai d'import sur la sauvegarde réelle (18/12/2026, local)

La sauvegarde n'est pas dans le dépôt (données personnelles). Commande :
`TJC_SAUVEGARDE=/chemin/tjc-backup-20261218 npm test --workspace @fafa/convex`.

| Ancienne table | Lignes | Résultat |
|---|---|---|
| racecourses | 5 | 5 hippodromes |
| jockeys, trainers, owners | 76 | 75 licences pour 75 personnes ; 1 rejet : propriétaire ou entraîneur sans nom ni écurie |
| horses | 52 | 52 chevaux ; leur ancien rating est repris comme valeur « enregistrée », à approuver |
| races | 8 | 8 courses ; les réunions sont regroupées par hippodrome et date |
| race_entries | 40 | 40 partants (les cotes ne sont pas reprises) |
| race_results | 10 | 4 fusionnés avec un engagement, 6 sans engagement créent le partant |
| tournaments, sessions, users | 3, 0, 77 | Non repris |

À vérifier côté métier : une course de la sauvegarde a un classement qui commence
à la 3e place (places 1 et 2 absentes). Il est importé tel quel et signalé.

Un second passage de l'import ne crée aucun document.

## Projet Convex de développement et pilote (étape 04B)

- Le workflow `Convex (développement)` déploie `packages/convex` sur le déploiement
  de développement du projet, régénère `convex/_generated`, puis charge les
  données fictives (`demo:remplir`, noms TEST). Il demande le secret GitHub
  `CONVEX_DEPLOY_KEY` (clé *Development*, sans accès à la production). Il se
  lance sur `main`, sur la branche du pilote, ou à la main.
- Depuis l'étape M3, toutes les pages publiques lisent Convex (le pilote
  `SOURCE_COURSES` est retiré). Les courses portent la date de leur réunion
  (`courses.date`, index `par_date` et `par_statut_date`) ; les données
  antérieures sont datées par `entretien:datesCourses`, que le déploiement
  de développement rejoue après chaque mise à jour.
- Vérifié le 18/12/2026 avec un faux serveur Convex local : la page affiche la
  course, le classement et l'allocation venant de Convex ; une course inconnue
  et un Convex arrêté retombent sur l'ancienne source (réponse 200).

## Déploiement de développement en service (19/12/2026)

- Le secret `CONVEX_DEPLOY_KEY` est en place. Chaque fusion dans `main` qui
  touche `packages/convex` passe les tests et le typage, puis se déploie seule
  sur le déploiement de développement (PR #29). Une PR qui touche le modèle
  est déployée et répétée sur ce même déploiement avant sa fusion.
- `convex/_generated`, écrit à la main, a été comparé au code généré par
  Convex lors du premier déploiement : aucun écart.
- Le déploiement de développement ne contient que des données TEST.

## Répétition du transfert (étape 04D)

Le workflow rejoue à chaque déploiement un transfert complet depuis une
ancienne base **fictive** (`scripts/ancienne-base-fictive.mjs` : 240
chevaux, 36 courses, 360 engagements, ex æquo, disqualifiés, non-partants,
noms TEST, ni e-mail ni téléphone) :

1. transfert interrompu volontairement après 3 lots ;
2. reprise complète : chaque lot est rejouable, rien n'est dupliqué ;
3. rejeu complet : zéro création attendue ;
4. rapprochement table par table (`rapprochement:releve`) : identifiants
   manquants ou en trop, champs différents, total et empreinte SHA-256.

Le moindre écart, rejet ou doublon fait échouer le workflow. Le compte rendu
s'affiche dans le résumé de l'exécution. Les arrivées ne sont jamais coupées
entre deux lots (`decouper`), pour que le contrôle du classement porte sur
toute la course ; l'import de la sauvegarde réelle utilise le même découpage.

Les mêmes scénarios tournent sans réseau dans `convex/transfert.test.ts`,
y compris la détection d'un document modifié après import.

## Décision par domaine (étape 04C)

Cible décidée par Fafa le 19/12/2026 : **Convex First complet**, sans
PostgreSQL ni Redis. Tous les domaines passent dans Convex, dans cet ordre
(une PR par étape, le site utilisable à chaque fin d'étape) :

| Étape | Domaine | Ce qui passe dans Convex |
|---|---|---|
| M1 | Comptes, sessions, droits | Convex Auth (mot de passe), profils et rôles, journal des comptes, limite des tentatives. **Fait côté Convex** (`docs/COMPTES.md`) ; l'interface bascule avec M2 |
| M2 | Outils d'administration | Saisie des courses, partants et arrivées avec historique ; fiches chevaux, personnes et hippodromes ; gestion des comptes |
| M3 | Pages publiques | Accueil, courses, fiches, plan du site |
| M4 | Ratings | Valeur handicap en kilos (barème France Galop) calculée à l'officialisation et publiée aussitôt (`docs/RATINGS.md`) ; API NestJS retirée |
| M5 | Retrait | NestJS, Prisma, PostgreSQL et Redis retirés ; serveur web Express sans données ; CI et recette sur Convex |
| M6 | Mise en ligne | Export planifié et restauration testée, déploiement de production, import unique des données réelles |

Depuis M5, Convex est la seule source de données.

Volumes : la base réelle exportée compte 311 lignes, très loin des limites
du plan gratuit relevées à l'étape 04 ; le point à surveiller reste le volume
de lecture mensuel des pages publiques.

## Ce qui reste

- Import de la sauvegarde réelle : seulement vers un déploiement décidé pour
  cela, jamais vers le développement partagé,
  avec `CONVEX_URL=… CONVEX_ADMIN_KEY=… node packages/convex/scripts/importer-sauvegarde.mjs <dossier>`.
  La clé d'administration et la sauvegarde ne se commitent pas.
- Outils d'administration sur Convex et bascule de l'espace privé (M2),
  puis M3 à M6 : PR suivantes.
