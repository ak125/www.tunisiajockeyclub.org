# Ratings

Décisions de Fafa du 22/12/2026 :

1. Le rating d'un cheval est **calculé par une formule**, pas saisi.
2. La formule est **celle de l'ancien site** (`ifha-rating-simple.service.ts`),
   reprise à l'identique dans `packages/convex/convex/lib/calculRating.ts`.
3. Le rating est **publié aussitôt** après l'officialisation, sans relecture.

## Quand

Dans la même transaction Convex que `courses.officialiser` ou
`courses.corrigerResultat` : tout est écrit, ou rien. Chaque cheval classé
(statut « couru » avec une place officielle) reçoit un rating ; un non-partant,
un non classé ou un disqualifié n'en reçoit pas.

Une correction remplace le rating calculé pour cette course. Si le cheval a
déjà un rating plus récent (correction d'une ancienne course), le nouveau
calcul est gardé dans l'historique mais ne remplace pas le rating courant.

## Formule (ancien site)

Sur les 5 dernières courses officielles où le cheval est classé :

| Élément | Règle |
|---|---|
| Points par place | 1er 100, 2e 85, 3e 75, 4e 65, 5e 60, ensuite 60 − 2 × (place − 5), au moins 30 |
| Écart au gagnant | − 2 points par longueur, au plus − 20 |
| Poids des courses | 1 pour la plus récente, − 0,1 par course, au moins 0,5 (moyenne pondérée) |
| Poids porté | − 2 points par kilo au-dessus de 55 kg (moyenne ; poids inconnu = 55 kg) |
| Terrain | + 2 si plus de 2 états de terrain différents |
| Classe | + 5 si une course « group », sinon + 3 si une course « listed » |
| Conversions | France et Émirats × 0,9 ; Royaume-Uni × 1,98 ; IFHA × 0,85 |
| Arrondi | au dixième |
| Confiance | 50 + 6 par course (au plus + 30), − 15 si le rating dépasse 100 ou passe sous 30, entre 20 et 95 |

Tous ces nombres sont dans `BAREME_ANCIEN_SITE`. Ils n'ont jamais été validés
par le club : la fiche publique le dit. Pour les corriger, on change ce barème
et sa version (`VERSION_ANCIEN_SITE`), enregistrée avec chaque rating.

## Ce qui est enregistré

Chaque rating garde la formule utilisée, la course qui l'a déclenché, les
courses retenues, la confiance, les ajustements et les conversions. L'historique
complet (`ratings.historique`) est réservé aux opérateurs et administrateurs ;
le public ne voit que le rating courant sur la fiche du cheval.

L'API NestJS des ratings (`/api/rating/*`, `/api/ratings/*`) est retirée.

## Vérification de la reprise

Le 22/12/2026, les fonctions de calcul de l'ancien service (extraites telles
quelles de l'historique Git) et `calculerRating` ont été comparées sur
100 000 cas tirés au hasard (1 à 5 courses, places 1 à 20, écarts, poids,
terrains et catégories variés) : **0 écart** sur le rating, la confiance et
les quatre conversions. Le même banc, avec une seule règle modifiée, trouve
des écarts dans 89 % des cas : il détecte bien une différence.

Différences voulues avec l'ancien site :

- seules les courses **officielles** où le cheval est **classé** comptent.
  L'ancien service prenait les 5 derniers résultats, même provisoires, et un
  résultat sans place y valait 85 points ;
- le rating est enregistré arrondi au dixième, la valeur que l'ancien site
  affichait (il gardait en base la valeur non arrondie).

## Limites de la formule (sur le fond)

Reprise fidèle ne veut pas dire juste. À faire valider ou remplacer par le club :

- **pas une échelle de handicap** : les points dépendent de la place, pas de
  la valeur des adversaires ; gagner 5 petites courses donne 100 ;
- **poids porté à l'envers** : porter plus lourd fait baisser le rating, alors
  qu'en handicap un cheval qui gagne chargé est jugé meilleur ;
- **distance ignorée** : une longueur vaut 2 points quelle que soit la
  distance ;
- **bonus de terrain** sans fondement de handicap (+ 2 pour la diversité) ;
- **conversions arbitraires** : × 0,85 pour l'IFHA et × 0,9 pour la France
  ne viennent d'aucune table officielle ; le × 1,98 du Royaume-Uni (0,9 × 2,2,
  comme une conversion de kilos en livres) donne des valeurs hors de l'échelle
  britannique.
