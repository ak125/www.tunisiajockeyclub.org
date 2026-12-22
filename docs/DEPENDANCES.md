# Dépendances : sécurité et mises à jour

> Document d'étape, conservé pour l'historique. Depuis l'étape M5, NestJS, Prisma,
> PostgreSQL et Redis sont retirés : les commandes et fichiers qui les citent ici
> n'existent plus. État actuel : `docs/DEMARRAGE.md` et `docs/EXPLOITATION.md`.

Contrôle : `npm audit --omit=dev` (code livré) et `npm audit` (outillage compris).

## État au 19 décembre 2026

| | Avant | Après ce lot |
|---|---|---|
| Code livré (`--omit=dev`) | 38 failles (4 critiques, 23 hautes) | 10 (1 critique, 4 hautes) |
| Tout compris | 94 | 58 |

Fait :
- 27 paquets jamais importés retirés : jspdf, xlsx, html2canvas, recharts,
  zustand, react-hook-form, sonner, cmdk, vaul, fuse.js, date-fns, zod et
  bcryptjs côté navigateur, passport-local, express-rate-limit, conform,
  cuid2, Playwright et @vitest/ui côté frontend, etc. Script `start` du
  frontend (react-router-serve) retiré : le site est servi par NestJS.
- Mises à jour à l'intérieur des plages déclarées (`npm update`).
- Prisma figé en 6.1.0 : les versions 6.13 et suivantes ajoutent des failles
  (effect 3, deepmerge-ts). Le passage à Prisma 7 sera un lot à part.

## NestJS 12 (Express 5)

- `@nestjs/*` 10 → 12, Express 4 → 5, `body-parser` remplacé par les
  analyseurs d'Express. `@nestjs/cli` et `@nestjs/schematics` retirés : la
  compilation passe par `tsc`.
- Le préfixe `/api` n'est plus un préfixe global avec exclusions (Express 5
  rend l'exclusion attrape-tout de l'ancienne configuration valable pour
  toutes les routes) : il est posé par module avec `RouterModule`
  (`app.module.ts`, liste `MODULES_API`). Un nouveau module d'API doit être
  ajouté à cette liste.
- Route attrape-tout des pages : `{*chemin}` (syntaxe Express 5).
- NestJS 12 est publié en ESM : Jest ne le charge plus. Les tests du backend
  passent à Vitest (avec SWC pour les métadonnées des décorateurs), comme le
  frontend et Convex. `npm test` ne change pas.

Failles du code livré après ce lot : 2 (vite et esbuild, serveur de
développement). Tout compris : voir `npm audit`.

## Restant, lot séparé

| Paquet | Pourquoi ce n'est pas dans ce lot |
|---|---|
| `vite` 5 et `esbuild` | Failles du serveur de développement, absent en production. Passage à Vite 6+ avec React Router 8 et React 19 |
