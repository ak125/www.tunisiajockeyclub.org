# Pages du site : état des données

Inventaire du 19 décembre 2026. Règle : une page n'affiche que des données
lues en base, ou elle n'existe pas. Aucune donnée d'exemple présentée comme
réelle, aucun nom de personne inventé.

## Pages publiques conservées

| Adresse | Source |
|---|---|
| `/` | Convex `publiques:accueil` : prochaines courses, derniers résultats, chiffres calculés (plafonnés à 5 000, affichés « 5 000+ ») |
| `/courses` | Convex `publiques:listeCourses` : filtre (à venir, terminées, annulées), pagination par « courses suivantes » |
| `/races/:id` | Convex `courses:fichePublique` : résultats affichés seulement une fois la course officialisée (404 et 503 explicites) |
| `/horse/:id` | Convex `publiques:cheval` : identité, entourage, bilan et courses (résultats officiels seulement) |
| `/jockey/:id`, `/trainer/:id` | Convex `publiques:licencie`, par licence : bilan, courses, chevaux entraînés ; ni coordonnées ni numéro de licence |
| `/login`, `/logout` | Session Convex Auth |
| `/mentions-legales` | Faits techniques seulement ; identification du club à fournir |

Les anciens identifiants (UUID de l'ancienne base) restent acceptés par
les fiches, pour que les liens existants fonctionnent.

Redirections 301 : `/courses/:id` et `/horses/:id` vers les fiches,
`/courses/search` et `/races/search` vers `/courses`.

## Référencement

| Adresse | Source |
|---|---|
| `/sitemap.xml` | Convex `publiques:planDuSite` : pages fixes, courses non annulées, chevaux actifs, jockeys et entraîneurs à licence active (identifiants et dates seulement). Convex en panne : 503 avec `Retry-After`, jamais de plan partiel |
| `/robots.txt` | Généré : ferme `/admin`, `/dashboard`, `/mot-de-passe`, `/login`, `/logout`, `/api/` et indique le plan du site |
| `/site.webmanifest` | Fichier statique, sans mention non vérifiée |

L'adresse publique vient de `SITE_URL` (ex. `https://www.exemple.com`),
sinon de la requête. À renseigner au moment de la mise en ligne, avec le
domaine `.com`.

Chaque fiche publique (course, cheval, jockey, entraîneur) a son propre titre
et sa description, tirés de la base. Une fiche introuvable ou indisponible
porte `noindex`.

Retirés de `public/` : l'ancien `sitemap.xml` et l'ancien `robots.txt`
(mauvais domaine, pages supprimées), une page de démonstration, un fichier de
cookies vide, les images de partage qui affichaient « certifiée IFHA depuis
1888 » (non vérifié) ou des pages supprimées, les logos du modèle Remix, et
l'icône Windows marquée « 1888 ». L'icône Apple est refaite à partir de
l'icône principale, sans date.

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

## Espace membre et administration (connexion requise)

| Adresse | Accès | Source |
|---|---|---|
| `/dashboard` (« Mon espace ») | tout membre connecté | Compte de la session ; volumes de la base (`/api/dashboard/data`) pour opérateurs et administrateurs |
| `/admin/courses` (« Saisie des courses ») | opérateurs et administrateurs | Liste des courses, création, fiche, partants et arrivée (Convex) ; annulation, officialisation, corrections avec motif, historisées |
| `/admin/comptes` (« Comptes ») | administrateurs | Liste, création avec mot de passe provisoire, rôle, activation, réinitialisation, historique (Convex) ; `docs/COMPTES.md` |
| `/mot-de-passe` (« Changer mon mot de passe ») | tout compte connecté | `POST /api/auth/mot-de-passe` ; seule page ouverte avec un mot de passe provisoire |
| `/admin/referentiels` (« Chevaux, personnes et hippodromes ») | opérateurs et administrateurs | Listes et fiches, création et modification, désactivation (Convex) ; `docs/REFERENTIELS.md` |
| `/admin` | administrateurs | Supervision (`/api/monitoring/alertes`) et ratings en base (`/api/ratings/list`), signalés « non validés par le club » |

Retirées : les 34 anciennes pages de `/dashboard/*`, `/admin/*`,
`/member/*`, `/executive-dashboard`, `/mobile-dashboard` et
`/secure-dashboard`. Presque toutes affichaient des données écrites en dur
ou tirées au hasard ; plusieurs appelaient des routes d'API qui n'existent
pas (`/api/rating/calculate`, `/api/user/profile`, `/api/settings/system`)
et affichaient alors des données de secours. 64 composants qui n'étaient
plus utilisés par aucune page ont été supprimés avec elles.

Les ratings ne sont plus lisibles sans compte : `GET /api/ratings/*`,
`/api/rating/ifha/*` (lecture et conversion) et `/api/dashboard/ratings`
sont réservés aux opérateurs et administrateurs tant que le club n'a pas
validé le calcul.

À reconstruire au besoin, sur des données réelles : gestion des comptes,
saisie des courses et des arrivées, validation des ratings.

## Parcours navigateur (Playwright)

`frontend/e2e/` vérifie les pages publiques dans un vrai navigateur, sur la
pile Docker de la CI (données fictives, aucune écriture) :

- axe-core : aucune violation d'accessibilité grave ou critique ;
- 390 px (mobile tactile) et 1280 px : aucun défilement horizontal ;
- aucune erreur JavaScript ni console (une ressource bloquée par la CSP
  compte comme une erreur) ;
- clavier : menu mobile, tableau du classement.

En local, sur une application démarrée :

```sh
cd frontend
E2E_URL=http://127.0.0.1:3000 npm run e2e
```

Ce lot a corrigé : contrastes insuffisants (verts, jaunes, lien du fil
d'Ariane), tableau du classement inaccessible au clavier, et une feuille de
polices Google chargée sur chaque page, bloquée par la CSP et inutilisée
(les polices sont celles du système : aucune ressource tierce, pas
d'adresse IP de visiteur transmise à Google).
