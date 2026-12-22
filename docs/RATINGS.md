# Valeur handicap (ratings)

Décisions de Fafa (22/12/2026) :

1. la valeur d'un cheval est **calculée**, pas saisie ;
2. elle est **publiée dès l'officialisation**, sans relecture ;
3. la formule de l'ancien site, d'abord reprise, est **remplacée** par une
   méthode appuyée sur une source officielle (voir « Pourquoi pas l'ancienne
   formule »).

## Source

France Galop, *Guide des handicaps 2026*, p. 5 et 6 :
<https://www.france-galop.com/sites/default/files/2026-03/france_galop_guide-des-handicaps_2026_hd.pdf>

- la valeur s'exprime **en kilos** ;
- chaque performance reçoit une **valeur course** qui tient compte des
  **poids portés** et des **écarts à l'arrivée** ;
- une longueur vaut 1 kg à 2 000 m en bon terrain, puis le barème suit la
  distance (ci-dessous) ;
- un cheval est généralement qualifié après **3 performances** (même règle
  à la BHA britannique : <https://www.britishhorseracing.com/regulation/guide-to-handicapping/>).

| Plat | kg par longueur | Obstacle | kg par longueur |
|---|---|---|---|
| 1 000 à 1 200 m | 2 | jusqu'à 3 800 m | 0,5 (1 kg pour 2 L) |
| 1 300 à 1 550 m | 1,5 | 3 900 à 4 400 m | 1 kg pour 3,5 L |
| 1 600 à 2 000 m | 1 | 4 500 m et plus | 1 kg pour 5 L |
| 2 100 à 2 400 m | 1 kg pour 1,5 L | | |
| 2 500 à 3 000 m | 1 kg pour 2 L | | |
| 3 100 m et plus | 1 kg pour 2,5 L | | |

Les distances entre deux tranches (1 250 m par exemple) prennent la tranche
la plus proche ; en dessous de 1 000 m, 2 kg.

## Calcul (`packages/convex/convex/lib/calculRating.ts`)

À l'officialisation ou à la correction d'une course, dans la même
transaction Convex :

1. **Écarts.** L'écart saisi en toutes lettres est l'écart au cheval classé
   juste avant (usage français). Il est lu en longueurs à la saisie
   (`lib/ecarts.ts`) : nez 0,05 ; courte tête 0,1 ; tête 0,2 ; courte
   encolure 0,25 ; encolure 0,3 ; « 1 L ½ » 1,5… Un texte illisible est
   refusé. « Loin » ou « distancé » est accepté sans mesure.
2. **Performance brute** de chaque cheval classé = poids porté − écart
   cumulé au gagnant × kg par longueur. Porter plus lourd à écart égal
   donne donc une valeur plus haute.
3. **Niveau de la course** (choix de ce module, le guide ne le précise pas) :
   la médiane, sur les chevaux qui avaient déjà une valeur publiée, de
   (valeur avant la course − performance brute). Sans aucun cheval de
   référence, le niveau est 0 : le gagnant reçoit le poids qu'il a porté.
4. **Valeur course** = performance brute + niveau, au demi-kilo. Elle est
   enregistrée sur le partant et affichée sur la fiche du cheval.
5. **Valeur du cheval** (choix de ce module) : rien avant 3 valeurs course,
   puis la moyenne des 2 meilleures des 3 dernières, au demi-kilo.

Pas de valeur course pour un non-partant, un non classé, un disqualifié, un
cheval sans poids connu, ni pour les chevaux classés après un écart non
mesuré : on ne devine pas.

Une correction recalcule la course. Un cheval qui n'a plus 3 valeurs course
perd la valeur issue de cette course. Si le cheval a déjà une valeur plus
récente (correction d'une ancienne course), le nouveau calcul est gardé dans
l'historique mais ne la remplace pas.

Tous les nombres sont dans `BAREME` ; chaque valeur enregistre la version du
barème (`kg-france-galop-2026-v1`) et les valeurs course qui la fondent.

## Ce qui reste à valider par le club

- le barème lui-même (adopter celui de France Galop, ou fournir le sien) ;
- les petits écarts (nez, tête, encolure), repris de l'usage britannique et
  français ;
- le niveau d'une course sans cheval de référence (poids porté du gagnant) ;
- la valeur du cheval (moyenne des 2 meilleures des 3 dernières) : à
  France Galop, une commission de 3 ou 5 handicapeurs décide ;
- le terrain : le barème vaut en bon terrain ; aucune correction n'est faite ;
- les remises de poids des apprentis : France Galop ne les compte pas ; le
  site ne les enregistre pas encore.

## Pourquoi pas l'ancienne formule

L'ancienne formule (`ifha-rating-simple.service.ts`) a d'abord été reprise et
vérifiée : 0 écart sur 100 000 cas tirés au hasard. Mais sur le fond elle
était fausse : points par place sans lien avec les adversaires, poids porté
compté à l'envers (− 2 points par kilo), distance ignorée, bonus de terrain
sans fondement, conversions IFHA (× 0,85), France (× 0,9) et Royaume-Uni
(× 1,98) sans aucune source. Les conversions sont retirées : aucune table
officielle n'a été trouvée pour les justifier.

## Données de l'ancien site

`lengths_behind` n'est pas repris à l'import : on ne sait pas s'il mesure
l'écart au gagnant ou au cheval précédent, et la sauvegarde contient des
valeurs incohérentes (un 6e à 1 L derrière un 5e à 6 L). Les anciennes
courses importées n'ont donc pas de valeur course.

## Accès

L'historique complet (`ratings.historique`, avec les calculs non publiés)
est réservé aux opérateurs et administrateurs. Le public voit la valeur
publiée et les valeurs course sur la fiche du cheval. L'API NestJS des
ratings est retirée.
