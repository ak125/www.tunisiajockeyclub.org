# Chevaux, personnes et hippodromes

Outil réservé aux opérateurs et aux administrateurs : `/admin/referentiels`
(lien « Chevaux, personnes et hippodromes » dans Mon espace et sur la page
de saisie des courses). Les règles sont vérifiées par l'API
(`/api/admin/referentiels/:type`), pas seulement par les pages.

| Fiche | Obligatoire | Unique |
|---|---|---|
| Hippodrome | nom, code (majuscules, chiffres, tirets) | code |
| Cheval | nom, immatriculation, date de naissance (pas dans le futur) | immatriculation |
| Jockey | nom, licence | licence |
| Entraîneur | nom, licence | licence |
| Propriétaire | un nom ou une écurie | numéro d'enregistrement |

## Choix

- **Pas de suppression.** Une fiche citée par une course doit rester : un
  cheval ou une personne qui ne court plus est désactivé (case « Actif »).
  Un cheval ou un jockey inactif ne s'inscrit plus comme partant.
- **Nom propre à la fiche.** Jockeys, entraîneurs et propriétaires ont leur
  propre prénom et nom (migration `2_noms_personnes`). Avant, le nom venait
  du compte de connexion lié, si bien qu'une personne sans compte n'avait pas
  de nom. La migration recopie les noms des comptes déjà liés ; le compte
  reste facultatif et ne sert qu'à la connexion.
- **Doublon** (code, immatriculation, licence, numéro) : refus 409 avec un
  message, aucune écriture.
- **Propriétaire ou entraîneur inconnu** sur une fiche cheval : refus 400.
- Un champ que l'API ne connaît pas est ignoré.

## API

| Méthode et chemin | Effet |
|---|---|
| `GET /api/admin/referentiels/:type` | Liste (1 000 fiches au plus), triée par nom |
| `GET /api/admin/referentiels/:type/:id` | Fiche |
| `POST /api/admin/referentiels/:type` | Création |
| `PATCH /api/admin/referentiels/:type/:id` | Modification des champs envoyés |

`:type` vaut `hippodromes`, `chevaux`, `jockeys`, `entraineurs` ou
`proprietaires` ; une autre valeur donne 404.

## Tests

- `referentiels.droits.spec.ts` : rôles exigés, type inconnu refusé.
- `referentiels.db-spec.ts` (`npm run test:base`, sur une vraie base) :
  création et modification, doublons, référence inconnue, contrôles d'ensemble.
- `referentiels.server.test.ts` (frontend) : lecture des formulaires.
