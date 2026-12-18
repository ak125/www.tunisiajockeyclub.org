# Modèle de données Convex (étape 04)

Proposition détaillée et justification :
[TJC, étape 04 : nouveau modèle de données Convex](https://claude.ai/artifact/6g1uZzWSy5L6DZpprZPaKK).
Choix validés pour la phase de développement le 18/12/2026 : une table `personnes`
avec des `licences`, trois rôles (membre, opérateur, administrateur), pas de
tournois ni de cotes. À revoir après les tests.

Le code est dans `packages/convex` (`@fafa/convex`). PostgreSQL reste la base de
référence : rien dans l'application ne lit encore Convex.

## Contenu

| Fichier | Rôle |
|---|---|
| `convex/schema.ts` | 12 tables, index, validateurs |
| `convex/lib/acces.ts` | Rôle du compte connecté, contrôlé dans chaque fonction qui écrit |
| `convex/lib/formats.ts` | Dates `AAAA-MM-JJ`, heures `HH:MM`, entiers (grammes, mètres, millimes, ms) |
| `convex/courses.ts` | Réunions, courses, partants, arrivée, officialisation, correction tracée |
| `convex/chevaux.ts` | Recherche sans accents, fiche, création |
| `convex/ratings.ts` | Proposition, approbation atomique, historique |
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

## Ce qui reste

- `convex/_generated` a été écrit à la main au format de `npx convex codegen`,
  faute de déploiement accessible depuis l'environnement de travail. Le premier
  `npx convex dev` sur un projet réel le régénère : le diff doit être vide ou
  limité à la mise en forme.
- Pour lancer l'import sur un vrai déploiement : créer le projet dans le compte
  Convex gratuit, puis `CONVEX_URL=… CONVEX_ADMIN_KEY=… node packages/convex/scripts/importer-sauvegarde.mjs <dossier>`.
  La clé d'administration ne se commite pas.
- Connexion par Convex Auth, pilote en lecture des pages de courses, sauvegarde
  hebdomadaire : PR suivantes.
