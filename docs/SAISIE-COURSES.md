# Saisie des courses et des arrivées (Convex)

Opérateurs et administrateurs : `/admin/courses`.

1. **Course** : hippodrome, date, heure, nom, discipline, piste, distance,
   allocation (en dinars, conservée en millimes).
2. **Partants** : enregistrés en une seule transaction (numéro, cheval,
   monte, poids). Un non-partant reste visible.
3. **Arrivée** : une fois la course courue. Places, ex æquo (1, 1, 3),
   non-classés et disqualifiés.
4. **Officialisation**, puis **correction** d'une arrivée officielle,
   réservée aux administrateurs, avec un motif obligatoire. Chaque saisie est
   conservée dans l'historique de la course.
5. **Annulation** possible tant que l'arrivée n'est pas saisie ; une course
   annulée peut être rétablie.

Code : `packages/convex/convex/saisie.ts`, `courses.ts` (règles et tests),
`frontend/app/routes/admin_.courses.*`.
