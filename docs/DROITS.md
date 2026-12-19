# Droits et environnements (étape 07)

## Principe

- Toute route de l'API demande une session, sauf celles marquées `@Public()`.
- Les rôles sont vérifiés côté serveur, à chaque requête, par `GlobalAuthGuard`
  (`backend/src/auth/global-auth.guard.ts`). Le frontend vérifie aussi
  (`requireAuth` dans `frontend/app/utils/auth.server.ts`), mais ce n'est
  qu'un confort : le serveur reste la seule autorité.
- La session ne contient que l'identifiant de l'utilisateur. Le rôle et le
  statut actif sont relus en base à chaque requête : un changement de rôle ou
  une désactivation s'applique immédiatement, sans reconnexion.
- Ordre de priorité des décorateurs : `@Roles` de méthode, `@Public` de
  méthode, `@Roles` de classe, `@Public` de classe. Sans décorateur : connexion
  obligatoire, tout rôle accepté.
- Réponses : 401 sans session, 403 avec un rôle insuffisant.

## Rôles

| Rôle | Qui | Peut |
|---|---|---|
| visiteur | sans compte | lire les pages et API publiques (courses, chevaux, jockeys, entraîneurs) |
| `member` | compte standard (membre, jockey, entraîneur, propriétaire) | son espace (`/dashboard`), sa session |
| `operator` | personnel du club | tableaux de bord de suivi (`/api/dashboard/data`), saisie des courses, des partants et des arrivées (`/admin/courses`), fiches des chevaux, des personnes et des hippodromes (`/admin/referentiels`) |
| `admin` | administrateurs | tout, dont calculs de rating, cache, supervision, `/admin` |

Les anciennes valeurs sont normalisées : `super_admin` devient `admin`, toute
valeur inconnue devient `member` (le moins privilégié).

## Inventaire des routes API

| Route | Accès |
|---|---|
| `POST /api/auth/login`, `POST /api/auth/logout` | public |
| `GET /api/auth/moi` | connecté |
| `GET /api/courses`, `/stats`, `/upcoming`, `/recent-results`, `/:id` | public |
| `GET /api/horses`, `/api/horses/stats` | public |
| `GET /api/profils/chevaux/:id`, `/jockeys/:id`, `/entraineurs/:id` | public (sans coordonnées) |
| `GET /api/ratings/ping` | public |
| `GET /api/ratings/horse/:id`, `/statistics`, `/list` | operator, admin (ratings non validés par le club, non publiés) |
| `POST /api/rating/ifha/convert`, `GET /list`, `/horse/:id/detail`, `/statistics` | operator, admin |
| `POST /api/rating/ifha/calculate/:id`, `/convert-all/:r`, `/recalculate-all`, `/cache/clear`, `GET /cache/metrics` | admin |
| `GET /api/dashboard/stats` | public (chiffres agrégés) |
| `GET /api/dashboard/ratings` | operator, admin |
| `/api/admin/courses/*` (liste, fiche, création, partants, arrivée et corrections) | operator, admin |
| `/api/admin/comptes/*` (liste, fiche, création, rôle, activation, réinitialisation du mot de passe) | admin |
| `POST /api/auth/mot-de-passe` (son propre mot de passe) | tout compte connecté, y compris avec un mot de passe provisoire |
| `/api/admin/referentiels/:type` (chevaux, jockeys, entraîneurs, propriétaires, hippodromes : liste, fiche, création, modification) | operator, admin |
| `GET /api/dashboard/data` | operator, admin (contient des e-mails) |
| `GET /api/dashboard/resume-admin` | admin |
| `GET /api/health` | public ; `/api/health/detailed` : admin |
| `GET /api/monitoring/live`, `/ready` | public (sondes) ; `/etat`, `/alertes` : admin |
| `/api/cache/*` | admin |

Retirés à cette étape : les routes de démonstration et de test
(`/api/test*`, `courses-test`, `ben-guerdane`, `events-demo`, `test/load`,
`test/performance`, `test-broadcast`…), l'ancien `/auth/login` à jetons et
les connexions simulées du frontend.

## Protections transverses

- Cookie `tjc.sid` : `HttpOnly`, `SameSite=Strict`, `Secure` en production.
- Écritures (POST, PUT, PATCH, DELETE) refusées en 403 si l'en-tête `Origin`
  ne correspond pas à l'hôte ni à `ORIGINES_AUTORISEES`, ou si le navigateur
  signale une requête intersite (`Sec-Fetch-Site: cross-site`).
- Limites par adresse IP : 20 tentatives de connexion par 15 minutes,
  120 écritures par minute, 600 lectures par minute. Elles visent l'abus :
  beaucoup de visiteurs mobiles partagent une adresse d'opérateur. Les appels
  internes du rendu serveur (boucle locale, sans `X-Forwarded-For`) et les
  fichiers statiques ne sont pas comptés.
- Mots de passe : bcrypt ; un e-mail inconnu prend le même temps qu'un
  mauvais mot de passe.
- `DATABASE_ENCRYPTION_KEY` doit faire 64 caractères hexadécimaux ; il n'y a
  plus de clé par défaut.

## Environnements

Seuls les noms de variables figurent ici, jamais de valeurs.

| Variable | Développement | CI | Production |
|---|---|---|---|
| `DATABASE_URL`, `DIRECT_URL` | base locale `tjc_dev` | base jetable du job | base de production, jamais ailleurs |
| `REDIS_URL` | Redis local | non utilisé | Redis de la pile Docker |
| `SESSION_SECRET` | valeur locale | non utilisé | secret propre, ≥ 32 caractères |
| `DATABASE_ENCRYPTION_KEY` | valeur locale | non utilisé | clé propre, 64 hex |
| `ORIGINES_AUTORISEES` | vide | vide | `https://` + domaine `.com` |
| `SOURCE_COURSES`, `CONVEX_URL` | optionnels | non utilisés | selon le pilote Convex |
| `CONVEX_DEPLOY_KEY` | — | secret GitHub (dev Convex) | jamais dans le dépôt |

Règles :
- Un fichier `.env*` réel n'est jamais commité ; seuls les `*.example` le sont.
- Les tests (Jest, Vitest, workflows) n'utilisent que des bases jetables et
  des identités fictives (`*@example.invalid`). Aucun job ne reçoit
  d'identifiants de production.
- Chaque environnement a ses propres secrets : ne jamais réutiliser une
  valeur de développement en production.

## Vérifier

```
npm test --workspace backend   # 28 tests : matrice des droits, session, origine, limites
```

## Retiré

- Le serveur WebSocket `/socket.io` (espace `/events`), ouvert à tous sans
  connexion et jamais utilisé par le site, et sa route `/api/api/events`
  (double préfixe) ; les routes de démonstration `/api/security/*`.

Mot de passe provisoire (compte créé ou réinitialisé par un administrateur) :
toute route privée répond 403 et toute page privée renvoie vers
`/mot-de-passe`, jusqu'au changement. Voir `docs/COMPTES.md`.
