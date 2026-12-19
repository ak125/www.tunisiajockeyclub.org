# Pages du site : état des données

Inventaire du 19 décembre 2026. Règle : une page n'affiche que des données
lues en base, ou elle n'existe pas. Aucune donnée d'exemple présentée comme
réelle, aucun nom de personne inventé.

## Pages publiques conservées

| Adresse | Source |
|---|---|
| `/` | API : prochaines courses, derniers résultats, chiffres (`/api/courses/*`) |
| `/courses` | API `/api/courses` (filtre, pagination) |
| `/races/:id` | API `/api/courses/:id` (Effect, 404 et 503 explicites) |
| `/horse/:id`, `/jockey/:id`, `/trainer/:id` | API `/api/profils/*`, sans coordonnées |
| `/login`, `/logout` | Session du backend |
| `/mentions-legales` | Faits techniques seulement ; identification du club à fournir |

Redirections 301 : `/courses/:id` et `/horses/:id` vers les fiches,
`/courses/search` et `/races/search` vers `/courses`.

## Pages publiques retirées

Données inventées, démonstrations ou pages de test, accessibles sans compte :

- Données inventées sur des chevaux, jockeys, propriétaires et entraîneurs
  aux noms réalistes : `/horses/advanced`, `/jockeys/advanced`,
  `/horses/:horseId` (ancienne fiche), `/statistics/advanced`,
  `/home`, `/home/advanced`, `/races/advanced`, `/rating` (classement de
  secours écrit en dur), `/rating/live`, `/rating/calculateur`, `/ifha`.
- Personne inventée avec nom, téléphone et date de naissance : `/profile`.
- Faits institutionnels non sourcés (« depuis 1888 », « certifié IFHA »,
  registre inventé) : `/statuts`, `/charte`, `/rating/reglementation`,
  `/reglementation/*`.
- Inscription factice (aucun compte créé, succès affiché) : les deux
  `/register`.
- Démonstrations et tests : `/design-system-demo`, `/professional-demo`,
  `/simple-test/*`, `/seo-config`, `/exports`, `/notifications`,
  `/licenses`, `/monitoring` (chiffres aléatoires ; la vraie supervision est
  `/api/monitoring/*`), `/health` (« base connectée » écrit en dur),
  `/dashboard/betting` (fichier vide ; le site n'est pas un site de paris),
  `_index-premium` (seconde page d'accueil).

Toutes répondent maintenant 404, avec une page « Page introuvable » en
français.

## Espace membre et administration (connexion requise) : à traiter

Ces pages ne sont plus dans le menu, mais restent accessibles après
connexion. Presque toutes affichent des données inventées. Classement
automatique (appels à l'API, littéraux, `Math.random`), à confirmer page par
page :

| Adresse | Fichier | État |
|---|---|---|
| `/admin` | `routes/admin.tsx` | données écrites en dur |
| `/admin/dashboard` | `routes/admin.dashboard.tsx` | données écrites en dur |
| `/admin/horses` | `routes/admin.horses._index.tsx` | chiffres tirés au hasard |
| `/admin/jockeys` | `routes/admin.jockeys._index.tsx` | formulaire ou sans données, à vérifier |
| `/admin/races` | `routes/admin.races._index.tsx` | données écrites en dur |
| `/admin/rating` | `routes/admin.rating._index.tsx` | données écrites en dur |
| `/admin/security` | `routes/admin.security.tsx` | formulaire ou sans données, à vérifier |
| `/admin/users` | `routes/admin.users.tsx` | formulaire ou sans données, à vérifier |
| `/dashboard` | `routes/dashboard.tsx` | mixte (API et données en dur) |
| `/dashboard` | `routes/dashboard._index.tsx` | chiffres tirés au hasard |
| `/dashboard/analytics` | `routes/dashboard.analytics._index.tsx` | chiffres tirés au hasard |
| `/dashboard/calendar` | `routes/dashboard.calendar._index.tsx` | mixte (API et données en dur) |
| `/dashboard/customization` | `routes/dashboard.customization.tsx` | données écrites en dur |
| `/dashboard/horses/:horseId` | `routes/dashboard.horses.$horseId.tsx` | chiffres tirés au hasard |
| `/dashboard/horses` | `routes/dashboard.horses._index.tsx` | mixte (API et données en dur) |
| `/dashboard/jockeys/:id` | `routes/dashboard.jockeys.$id.tsx` | données écrites en dur |
| `/dashboard/jockeys` | `routes/dashboard.jockeys._index.tsx` | données écrites en dur |
| `/dashboard/performance` | `routes/dashboard.performance._index.tsx` | chiffres tirés au hasard |
| `/dashboard/races` | `routes/dashboard.races._index.tsx` | mixte (API et données en dur) |
| `/dashboard/ratings` | `routes/dashboard.ratings._index.tsx` | mixte (API et données en dur) |
| `/dashboard/ratings/bulk-calculate` | `routes/dashboard.ratings.bulk-calculate.tsx` | chiffres tirés au hasard |
| `/dashboard/ratings/calculate` | `routes/dashboard.ratings.calculate.tsx` | mixte (API et données en dur) |
| `/dashboard/ratings/convert` | `routes/dashboard.ratings.convert.tsx` | mixte (API et données en dur) |
| `/dashboard/ratings/performance` | `routes/dashboard.ratings.performance.tsx` | mixte (API et données en dur) |
| `/dashboard/ratings/reglementation` | `routes/dashboard.ratings.reglementation.tsx` | données écrites en dur |
| `/dashboard/settings` | `routes/dashboard.settings._index.tsx` | mixte (API et données en dur) |
| `/dashboard/tournaments` | `routes/dashboard.tournaments._index.tsx` | mixte (API et données en dur) |
| `/executive-dashboard` | `routes/executive-dashboard.tsx` | mixte (API et données en dur) |
| `/member` | `routes/member.tsx` | données écrites en dur |
| `/member` | `routes/member._index.tsx` | données écrites en dur |
| `/member/horses` | `routes/member.horses._index.tsx` | données écrites en dur |
| `/member/races` | `routes/member.races._index.tsx` | données écrites en dur |
| `/mobile-dashboard` | `routes/mobile-dashboard.tsx` | mixte (API et données en dur) |
| `/secure-dashboard` | `routes/secure-dashboard.tsx` | mixte (API et données en dur) |
