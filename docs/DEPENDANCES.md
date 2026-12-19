# Dépendances : sécurité et mises à jour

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

## Restant, lots séparés

| Paquet | Pourquoi ce n'est pas dans ce lot |
|---|---|
| `@nestjs/*` 10, et par eux express 4, body-parser, multer, qs, path-to-regexp, file-type | Montée de version majeure de NestJS (Express 5) : changement de comportement du routage, à prouver seul |
| `vite` 5 et `esbuild` | Failles du serveur de développement, absent en production. Passage à Vite 6+ avec React Router 8 et React 19 |
| `picomatch` 4.0.1 | Tiré par `@nestjs/cli` (outillage), suit la montée de NestJS |
