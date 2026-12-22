# Saisie des courses, des partants et des arrivées

Outil réservé aux opérateurs et aux administrateurs : `/admin/courses`
(lien « Saisie des courses » dans Mon espace). Toutes les règles sont
vérifiées par l'API (`/api/admin/courses`), pas seulement par les pages.
Les chevaux, personnes et hippodromes se saisissent à part :
`docs/REFERENTIELS.md`.

## Déroulé

1. **Course** : hippodrome, date, heure de départ (heure de Tunis), numéro,
   nom, distance ; le reste est facultatif. Deux courses ne peuvent pas avoir
   le même numéro le même jour sur le même hippodrome.
2. **Partants** : numéro, cheval, jockey, corde, poids, non-partant avec
   motif. Enregistrer remplace la liste. Refusé : cheval, numéro ou corde en
   double, jockey sur deux chevaux, plus de partants que le maximum.
3. **Arrivée** : possible seulement après l'heure de départ. Place vide =
   non classé. Ex æquo : même place, puis la place suivante saute
   (1, 1, 3). Un disqualifié garde la place où il a franchi la ligne et
   apparaît après les classés, sans place officielle. La course passe en
   « arrivée saisie ».
4. **Correction** : une arrivée déjà enregistrée ne se corrige qu'avec un
   motif. Chaque enregistrement (première saisie et corrections) est
   conservé dans `race_result_revisions` : auteur, date, motif, arrivée
   complète. L'historique s'affiche sur la fiche de saisie.

Après l'arrivée, la date, l'heure, l'hippodrome, le numéro, le statut et
les partants ne changent plus. Une course programmée peut être annulée,
puis rétablie ; une course annulée n'a pas d'arrivée.

## Garanties

- Chaque écriture d'une course se fait dans une transaction qui verrouille
  la course : deux saisies simultanées passent l'une après l'autre (testé
  sur une vraie base : `npm run test:base --workspace backend`).
- Les gagnants publiés excluent les disqualifiés ; la supervision compte
  comme incohérente une arrivée dont les places ne suivent pas la règle
  des ex æquo.

## Pas encore couvert

- Saisie des chevaux, jockeys et hippodromes eux-mêmes (référentiels).
- Recalcul des ratings après une arrivée ou une correction.
- Compteurs de victoires stockés sur les jockeys (`wins`, `places`) : non
  mis à jour par la saisie.

## Dans Convex (étape M2)

Les mêmes outils existent côté Convex (`packages/convex/convex/saisie.ts`),
avec le rôle vérifié dans chaque fonction. L'interface bascule sur Convex
avec la connexion, à la fin de M2 ; d'ici là, le site utilise NestJS.

- `saisie:creerCourse` crée la réunion du jour (hippodrome + date) si besoin ;
  `saisie:modifierCourse` peut déplacer une course tant que l'arrivée n'est
  pas saisie.
- `saisie:enregistrerPartants` remplace la liste entière, en une seule
  transaction : cheval actif et engagé une fois, dossards uniques, un jockey
  par cheval partant, jockey licencié actif, motif obligatoire pour un
  non-partant (qui ne compte pas dans le maximum). Entraîneur et propriétaire
  sont figés au jour de l'engagement.
- L'arrivée (`courses:enregistrerArrivee`), l'officialisation et les
  corrections (`courses:corrigerResultat`, administrateur) sont tracées dans
  `decisionsResultat`, avec l'état avant et après.

Tests : `packages/convex/convex/saisie.test.ts` et `courses.test.ts`.
