# Étape 05 : erreurs maîtrisées avec Effect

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

- `frontend/app/server/courses/fiche-course.server.ts` : erreurs nommées
  (`SaisieInvalide`, `CourseIntrouvable`, `AccesRefuse`, `DelaiDepasse`,
  `SourceIndisponible`, `ReponseIncoherente`), délai, reprises, pilote Convex.
- `frontend/app/server/courses/fiche-course.server.test.ts` : succès, absence,
  identifiant invalide, panne, délai annulé, récupération, réponse incohérente,
  pilote Convex.
- `backend/src/courses/` : `getCourseById` renvoie `null` si absente, le
  contrôleur répond 404 ; la requête Prisma (`select` + `include` mélangés,
  refusée par Prisma) est réparée.
- `backend/src/security/security.module.ts` : le limiteur « auth »
  (5 par 15 min) ne compte plus que les POST de connexion. Les autres limites
  (10/s, 100/min, 1000/15 min) s'appliquent toujours à tout.

## Règles pour la suite

- Une lecture peut être reprise ; une écriture ne l'est jamais automatiquement
  sans clé d'idempotence.
- On n'affiche jamais de données inventées pour masquer une erreur.
- Si la requête du visiteur est abandonnée, la lecture est interrompue
  (`request.signal`).
