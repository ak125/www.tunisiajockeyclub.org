# Étape 05 : erreurs maîtrisées avec Effect

> Document d'étape, conservé pour l'historique. Depuis l'étape M5, NestJS, Prisma,
> PostgreSQL et Redis sont retirés : les commandes et fichiers qui les citent ici
> n'existent plus. État actuel : `docs/DEMARRAGE.md` et `docs/EXPLOITATION.md`.

Premier parcours converti : **la fiche d'une course** (`/races/:id`).

## Ce qui a changé

| Avant | Après |
|---|---|
| Toute erreur affichait « Course non trouvée », ou des résultats écrits en dur | Trois issues distinctes : course affichée, course introuvable (404), source indisponible (503 + bouton « Réessayer ») |
| L'API renvoyait « Course Mock 1 » quand Prisma échouait | L'API renvoie la vraie course, 404 si elle n'existe pas, et laisse remonter une panne |
| Aucun délai : une base bloquée bloquait la page | 2,5 s par tentative ; la requête HTTP est annulée au-delà |
| Aucune reprise | 2 reprises (200 ms puis 400 ms), **uniquement** sur panne ou délai, parce que c'est une lecture |
| Une course terminée sans résultats n'affichait rien | « Résultats pas encore publiés » |

## Où

- `frontend/app/server/lecture/lecture-api.server.ts` : politique commune à
  toutes les lectures publiques. Erreurs nommées (`SaisieInvalide`,
  `Introuvable`, `AccesRefuse`, `DelaiDepasse`, `SourceIndisponible`,
  `ReponseIncoherente`), délai, reprises, et `issuePourPage` qui ramène
  chaque lecture à trois issues (ok, introuvable, indisponible).
- `frontend/app/server/courses/fiche-course.server.ts` : conversion de la
  fiche course et pilote Convex, sur cette politique.
- `frontend/app/server/courses/fiche-course.server.test.ts` : succès, absence,
  identifiant invalide, panne, délai annulé, récupération, réponse incohérente,
  pilote Convex.
- `backend/src/courses/` : `getCourseById` renvoie `null` si absente, le
  contrôleur répond 404 ; la requête Prisma (`select` + `include` mélangés,
  refusée par Prisma) est réparée.
- `backend/src/security/security.module.ts` : le limiteur « auth »
  (5 par 15 min) ne compte plus que les POST de connexion. Les autres limites
  (10/s, 100/min, 1000/15 min) s'appliquent toujours à tout.

## Extension aux fiches publiques

Les fiches cheval, jockey et entraîneur (`/horse/:id`, `/jockey/:id`,
`/trainer/:id`) suivent la même politique (`server/profils/profils.server.ts`
et ses tests) : réponse de l'API vérifiée, 404 « introuvable » avec un message
propre, 503 « momentanément indisponible » avec « Réessayer » (composants
communs `components/etat/EtatsLecture.tsx`). Avant, une panne levait une
erreur générique, et une réponse mal formée pouvait faire planter la page.

Vérifié dans la pile Docker : base arrêtée, les trois fiches et la fiche
course répondent 503 avec le message ; base rétablie, 200.

## Règles pour la suite

- Une lecture peut être reprise ; une écriture ne l'est jamais automatiquement
  sans clé d'idempotence.
- On n'affiche jamais de données inventées pour masquer une erreur.
- Si la requête du visiteur est abandonnée, la lecture est interrompue
  (`request.signal`).
