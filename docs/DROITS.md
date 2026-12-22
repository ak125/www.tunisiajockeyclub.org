# Droits et sessions (Convex, depuis l'étape M2)

## Principe

- L'espace privé (connexion, Mon espace, administration) passe entièrement par
  Convex. NestJS ne sert plus que les pages et les API publiques encore en
  PostgreSQL, en attendant M3 à M5.
- Les droits sont vérifiés dans Convex, à chaque appel, par
  `packages/convex/convex/lib/acces.ts` (`exigerRole`). Le frontend vérifie
  aussi (`requireAuth` dans `frontend/app/utils/auth.server.ts`), mais ce n'est
  qu'un confort : Convex reste la seule autorité.
- Le profil (rôle, activation, mot de passe provisoire) est relu à chaque
  appel : un changement de rôle ou une désactivation s'applique tout de suite.
- Réponses des pages : redirection vers `/login` sans session, `403` avec un
  rôle insuffisant, `/mot-de-passe` tant qu'un mot de passe provisoire n'est
  pas changé.

## Rôles

| Rôle | Qui | Peut |
|---|---|---|
| visiteur | sans compte | lire les pages publiques |
| `membre` | compte standard | Mon espace, changer son mot de passe |
| `operateur` | personnel du club | saisie des courses, des partants et des arrivées ; fiches des chevaux, des licenciés et des hippodromes |
| `administrateur` | administrateurs | tout, dont la supervision, les corrections d'arrivée officielle et les comptes |

## Sessions

- Convex Auth, identifiant et mot de passe. Pas d'inscription libre.
- Deux cookies `httpOnly`, `SameSite=Lax`, `Secure` derrière HTTPS : un jeton
  d'accès d'une minute et un jeton de rafraîchissement. Le serveur du site les
  renouvelle à chaque réponse (`frontend/app/server/convex/session.server.ts`).
- Une session se ferme après 12 h sans activité et au plus tard après
  30 jours (`packages/convex/convex/auth.ts`).
- Déconnexion, désactivation, réinitialisation ou changement de mot de passe :
  la session est supprimée dans Convex. Un ancien jeton cesse d'ouvrir l'accès
  dès l'appel suivant, car chaque appel relit la session.
- Les formulaires refusent une origine étrangère (contrôle d'origine du
  serveur, en plus de `SameSite=Lax`).

## Routes privées

| Page | Accès |
|---|---|
| `/login`, `POST /logout` | public |
| `/mot-de-passe`, `/dashboard` | connecté |
| `/admin/courses`, `/admin/referentiels` | operateur, administrateur |
| `/admin`, `/admin/comptes` | administrateur |

Les anciennes API de NestJS (`/api/auth/*`, `/api/admin/*`,
`/api/dashboard/*`) sont retirées. L'API des ratings est retirée (M4) : les
ratings vivent dans Convex (`docs/RATINGS.md`). La dernière API privée de
NestJS (`/api/monitoring/*`) n'accepte plus aucune session et répond `401` :
elle disparaît avec le retrait de NestJS (M5).

## Vérification

- Convex : tests de `packages/convex` (sessions réelles, rôles, révocation).
- Site : `scripts/recette.sh` (connexion par formulaire, droits par rôle,
  déconnexion, réutilisation d'anciens cookies, origine étrangère), lancé en
  CI contre un Convex local (workflow Docker).
