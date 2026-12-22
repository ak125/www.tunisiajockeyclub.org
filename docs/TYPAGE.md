# Typage TypeScript (étape 03A)

> Document d'étape, conservé pour l'historique. Depuis l'étape M5, NestJS, Prisma,
> PostgreSQL et Redis sont retirés : les commandes et fichiers qui les citent ici
> n'existent plus. État actuel : `docs/DEMARRAGE.md` et `docs/EXPLOITATION.md`.

Décembre 2026. Ce lot ne touche ni au routeur, ni au compilateur : il reste en TypeScript 5.1.
Il peut être annulé indépendamment de la migration React Router (étape 03B).

## Options effectives

| Option | Backend avant | Backend après | Frontend avant | Frontend après |
|---|---|---|---|---|
| `strict` | oui | oui | oui | oui |
| `noImplicitAny` | oui (via strict) | oui | **non** | **oui** |
| `noUncheckedIndexedAccess` | non | **oui** | non | non (37 erreurs) |
| `exactOptionalPropertyTypes` | non | non (6 erreurs) | non | non (26 erreurs) |
| Erreurs `tsc` | 0 | 0 | 139 | **0** |

Le typecheck est maintenant **bloquant** en CI. Le typage des tests est séparé
(`tsconfig.test.json`, `npm run typecheck:tests`) et reste informatif : 33 erreurs.

## Méthode

- Les réponses JSON de l'API Nest lues par les loaders sont décrites dans `frontend/app/types/api.ts`.
  Ces types décrivent ce que les écrans lisent ; ils ne valident pas la réponse à l'exécution.
  La validation viendra avec la refonte des données (étape 04).
- Quand un écran mélangeait données de l'API et données de démonstration de formes différentes,
  les deux reçoivent le même type plutôt qu'une assertion.
- Aucune suppression globale (`@ts-ignore`, `any` implicite autorisé) n'a été ajoutée.

## Défauts réels révélés par le typage et corrigés

| Écran ou module | Défaut | Correction |
|---|---|---|
| `/login` | `createUserSession(user, redirectTo)` : mauvaise signature, la connexion plantait après un mot de passe correct | Appel avec `{ request, user, redirectTo }` |
| `/admin`, `/admin/rating`, `/member`… | Les loaders lisaient un `context` inexistant (plantage) et l'option `minRole` était ignorée : **aucun contrôle de rôle** | Passage par `~/shared/middleware/security` avec `requireRole` ; les pages admin exigent le rôle `admin` ou `super_admin` |
| `/secure-dashboard` | `requireAuth(request, ['super_admin', 'admin'])` ignorait la liste de rôles | `requireAuth` vérifie maintenant les rôles et répond 403 |
| `getUserFromContext` | Lisait `context.session`, que Nest ne fournit pas : toujours vide | Lit `context.user`, transmis par `remix.controller.ts` |
| `/home` | Le tableau de bord était rendu sans ses données (plantage au rendu) | Données vides explicites, à brancher à l'étape 04 |
| Listes de chevaux et ratings | « Invalid Date » quand la dernière course est absente | Affiche « — » |
| `ExecutiveButton` | La propriété `type` était ignorée | Transmise au bouton |
| `NavBar.tsx` / `Navbar.tsx` | Deux fichiers ne différant que par la casse : clonage cassé sous Windows et macOS | `NavBar.tsx`, inutilisé, supprimé |
| Route nommée `import { useState } from "react";` | Nom de fichier invalide sous Windows | Retirée (contenu conservé dans l'historique Git) |

Fichiers supprimés parce qu'ils n'étaient importés nulle part et ne compilaient pas :
`OptimizedHomePage.tsx`, `LazyPages.tsx`, `dashboard/layout.tsx`, `recent-races.tsx`, `stats-cards.tsx`,
`theme-customizer.tsx`, `theme-customizer-simple.tsx`, `dev-auth.ts`.

## Tests

`@vitejs/plugin-react`, absent, empêchait Vitest de démarrer. Avec lui : **120 tests, 97 réussis, 23 en échec**
(composants dont l'interface a changé depuis l'écriture des tests, module `auth.server` introuvable).
Ils sont lancés en CI sans bloquer, en attendant leur remise à niveau.

## Évaluation de TypeScript 7 (lot séparé, non appliqué)

Testé le 18/12/2026 avec `typescript@7.1.2` (version `latest` sur npm), sans modifier le dépôt.

| Contrôle | Résultat |
|---|---|
| Configuration actuelle | Refusée : `moduleResolution: node` (backend), `esModuleInterop: false` et `baseUrl` (frontend) ont été retirés en TS 7 |
| Backend avec `module`/`moduleResolution: nodenext` | 0 erreur, 107 fichiers émis comme avec TS 5.1 |
| Métadonnées d'injection Nest (`emitDecoratorMetadata`) | Présentes et identiques ; l'application démarre et répond (`/`, `/api/dashboard/stats`, fiche course : 200) |
| Frontend avec `esModuleInterop: true` et `paths` sans `baseUrl` | 0 erreur |
| Temps du typecheck backend | 0,4 s contre 3,6 s en TS 5.1 |

**Blocage restant :** TypeScript 7 (compilateur natif) ne fournit pas l'API JavaScript de la 5.x,
dont dépend typescript-eslint. Les autres outils (Vite, Remix, Prisma) n'ont pas été testés avec la 7
seule. La version 5.x doit donc rester installée à côté.

**Test minimal de déblocage :** dans un lot dédié, ajouter `typescript@7` à côté de la 5.x (alias npm),
appliquer les trois changements de configuration ci-dessus, faire tourner `tsc` 7 pour `typecheck` et `build`,
et vérifier que `npm run lint`, `npm run build` (Vite) et `prisma generate` passent toujours.
