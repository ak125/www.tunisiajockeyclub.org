# Comptes de connexion

Outil réservé aux administrateurs : `/admin/comptes` (lien « Comptes » dans
Mon espace). Les règles sont vérifiées par l'API (`/api/admin/comptes`).
Chaque personne connectée peut changer son mot de passe : `/mot-de-passe`
(lien « Changer mon mot de passe » dans Mon espace).

## Déroulé

1. **Création** : e-mail, prénom, nom, rôle (membre, opérateur,
   administrateur). Le site n'envoie pas d'e-mail : un mot de passe
   provisoire (4 groupes de 4 caractères, sans caractère ambigu) est affiché
   **une seule fois** à l'administrateur, qui le transmet par un moyen sûr.
   La réponse n'est jamais mise en cache.
2. **Première connexion** : avec un mot de passe provisoire, toutes les
   pages et routes privées renvoient vers `/mot-de-passe` (l'API répond 403
   sauf `GET /api/auth/moi` et `POST /api/auth/mot-de-passe`). Nouveau mot
   de passe : 12 caractères au moins, différent du provisoire.
3. **Changement de mot de passe** : l'actuel est vérifié ; les autres
   sessions du compte sont fermées, celle en cours est rouverte (nouvel
   identifiant de session). Compté comme une tentative de connexion pour la
   limite par adresse.
4. **Réinitialisation** par un administrateur : nouveau provisoire, l'ancien
   mot de passe ne marche plus, les sessions du compte sont fermées.
5. **Rôle et activation** : effet immédiat, le rôle étant relu à chaque
   requête. Désactivé, le compte ne se connecte plus et ses sessions sont
   fermées. Un compte n'est jamais supprimé : il est cité par l'historique.

## Garde-fous

- Un administrateur ne change ni son propre rôle ni son propre état
  (un autre administrateur le peut), et ne réinitialise pas son propre mot de
  passe (il le change lui-même).
- Il reste toujours au moins un administrateur actif. Les modifications de
  comptes passent une par une (verrou PostgreSQL `pg_advisory_xact_lock`) :
  deux administrateurs qui se retirent mutuellement en même temps ne
  passent pas tous les deux (testé sur base réelle ; le test échoue si l'on
  retire le verrou).
- E-mail unique, sans distinction de casse : refus 409.
- Historique `account_events` : création, rôle (avant → après), activation,
  désactivation, nom, réinitialisation, changement par la personne ; auteur
  et date. Jamais de mot de passe, provisoire ou non.

## Sessions

La session (Redis) garde l'identifiant du compte et sa date d'ouverture.
Une session ouverte avant le dernier changement de mot de passe
(`users.password_changed_at`) est refusée à la requête suivante.

Une page qui ouvre, rouvre ou ferme la session recopie le cookie posé par
l'API ; la session de la requête de page elle-même n'écrit alors pas son
propre cookie par-dessus (`src/remix/session-posee.ts`). Sans cela,
l'ancien cookie, renouvelé à chaque requête, revenait en dernier et
déconnectait la personne juste après son changement de mot de passe.

## Tests

- `comptes.droits.spec.ts` : routes réservées aux administrateurs, format
  du mot de passe provisoire.
- `comptes.db-spec.ts` (`npm run test:base`) : création, e-mail en double,
  changement et réinitialisation (sessions fermées), garde-fous, concurrence.
- `auth/droits.spec.ts` : mot de passe provisoire (routes fermées), sessions
  antérieures au changement refusées.
- `remix/session-posee.spec.ts` : un seul cookie de session dans la réponse.
- Frontend : `auth.server.test.ts` (renvoi vers `/mot-de-passe`),
  `comptes.server.test.ts` (formulaires).

## Dans Convex (étape M1)

Les mêmes règles existent désormais côté Convex (`packages/convex/convex/comptes.ts`),
avec Convex Auth 2 pour la connexion. L'interface privée bascule sur Convex
avec les outils d'administration (étape M2), d'un seul coup, pour éviter
deux connexions différentes en parallèle. D'ici là, le site utilise encore
la version NestJS décrite plus haut.

- **Connexion** : identifiant (en minuscules) et mot de passe, haché en
  argon2id par Convex Auth. Pas d'inscription libre : `signUpWithUsernamePassword`
  n'est pas exporté, et toute création passe par `comptes:creer`
  (administrateur). Les tentatives de mot de passe sont limitées par Convex Auth.
- **Sessions** : jetons signés par le déploiement Convex, sans clé à gérer.
  Désactiver un compte ou réinitialiser son mot de passe révoque ses
  sessions ; changer son mot de passe révoque les autres sessions, pas
  celle en cours. Un compte désactivé ne peut plus se connecter.
- **Droits** : chaque fonction protégée relit le profil (`lib/acces.ts`) :
  connecté, actif, mot de passe provisoire changé, rôle demandé. Un
  changement de rôle s'applique sans reconnexion.
- **Garde-fous** : un administrateur ne change ni son rôle ni son activation ;
  il reste toujours un administrateur actif. Le journal (`journalComptes`)
  ne contient aucun mot de passe.
- **Premier administrateur** : seulement en ligne de commande, et seulement
  s'il n'en existe aucun :
  `npx convex run comptes:amorcer '{"identifiant":"…","nomAffiche":"…"}'`
  affiche un mot de passe provisoire à changer à la première connexion.
- **Anciens comptes** : les mots de passe de PostgreSQL ne sont pas repris.
  À l'import des données réelles (M6), chaque compte recevra un mot de
  passe provisoire.

Tests : `packages/convex/convex/comptes.test.ts` (connexion, provisoire,
sessions, droits, garde-fous), sur de vraies sessions Convex Auth.
