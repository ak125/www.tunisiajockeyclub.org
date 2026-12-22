# Droits et sessions (Convex, depuis l'étape M2)

## Principe

- Tout le site passe par Convex : pages publiques, connexion, Mon espace et
  administration. Depuis l'étape M5, le serveur web (Express) ne garde ni
  données ni sessions et n'expose plus aucune API métier.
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

NestJS est retiré (M5) : toute adresse `/api/...` répond `404`, sauf les deux
sondes publiques `/api/monitoring/live` et `/api/monitoring/ready`, qui ne
renvoient aucune donnée. Le serveur web refuse les écritures venues d'une
autre origine (`403`) et limite les requêtes par adresse IP (`429`).

## Vérification

- Convex : tests de `packages/convex` (sessions réelles, rôles, révocation).
- Site : `scripts/recette.sh` (connexion par formulaire, droits par rôle,
  déconnexion, réutilisation d'anciens cookies, origine étrangère), lancé en
  CI contre un Convex local (workflow Docker).
