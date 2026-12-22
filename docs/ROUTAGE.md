# Routage : passage de Remix 2 à React Router 7 (étape 03B)

Cette étape remplace Remix 2.15.2 par React Router 7.18.8, son successeur direct.
Les URL, les loaders, les actions et le rendu serveur restent les mêmes. Le typage
(étape 03A) et le routage sont livrés dans deux PR séparées, pour pouvoir annuler
l'une sans l'autre.

## Ce qui change

| Élément | Avant | Après |
|---|---|---|
| Paquets frontend | `@remix-run/node`, `react`, `serve`, `dev` | `react-router`, `@react-router/node`, `serve`, `dev` |
| Adaptateur serveur | `@remix-run/express` | `@react-router/express` (d'abord dans NestJS ; depuis M5 dans `backend/src/serveur.ts`) |
| Config | plugin `remix()` dans `vite.config.ts` | `reactRouter()` + `react-router.config.ts` |
| Routes | `remix-flat-routes` via l'option `routes` | même convention, déclarée dans `app/routes.ts` |
| Entrées | `RemixServer`, `RemixBrowser` | `ServerRouter`, `HydratedRouter` |
| Réponses | `json(...)` | objet simple, `data(..., { status })` si un statut est nécessaire, `Response.json` pour les routes ressources |
| Scripts | `remix vite:build`, `remix-serve` | `react-router build`, `react-router-serve` |

`vite.config.optimized.ts` (variante Remix jamais utilisée) et le plugin ESLint
`remix-react-routes` (incompatible, il exige `@remix-run/dev`) sont supprimés.

Le passage s'est fait en deux commits : d'abord les drapeaux de compatibilité Remix v3
(single fetch, config de routes), vérifiés seuls, puis le changement de paquets.

## Vérifications (18/12/2026, Node 24.22 et 22.23)

- Typecheck frontend et backend : 0 erreur. Tests Vitest : 97 sur 120, comme avant.
- Manifeste des routes : 87 routes, mêmes identifiants, mêmes parents, mêmes loaders et
  actions. Seule différence : les routes index n'ont plus de `/` final dans leur chemin
  (`horses/` devient `horses`), ce qui ne change pas les URL servies.
- 74 URL appelées avant et après : statut, redirection, type de contenu, cache, titre,
  `robots` et `canonical` identiques. Les seules différences de texte sont des heures
  et des valeurs aléatoires déjà présentes avant.
- Navigateur : la page s'hydrate, un clic sur un lien navigue côté client
  (requête `/rating.data`, pas de rechargement). Affichage mobile identique à la
  référence de l'étape 02.
- Les erreurs d'hydratation React #418 et #425 (défaut D6) existaient avant : horloge
  et positions aléatoires rendues côté serveur sur l'accueil. Non traitées ici.

## Retour arrière

Annuler les deux commits de l'étape 03B (`git revert`), puis `npm ci` et `npm run build`.
Aucune donnée ni migration n'est concernée.

## Suite

React Router 8 exige React 19.2, Vite 7 et Node 22.22 ou plus. Ce sera un lot séparé,
avec la montée de React. Les avertissements « Future Flag » affichés au build préparent
ce passage.
