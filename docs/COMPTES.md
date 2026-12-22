# Gestion des comptes (Convex)

Réservée aux administrateurs : `/admin/comptes`.

- **Création** : identifiant (minuscules, chiffres, `.`, `_`, `-` ; 3 à 64
  caractères), nom affiché et rôle. Le site n'envoie pas d'e-mail : un mot de
  passe provisoire s'affiche une seule fois. La personne doit le changer à sa
  première connexion ; aucune autre page ne lui est ouverte avant.
- **Fiche** : nom affiché, rôle, activation, réinitialisation du mot de
  passe. Chaque changement est inscrit dans l'historique du compte (qui, quoi,
  quand).
- **Garde-fous** : un administrateur ne peut ni se retirer son rôle ni se
  désactiver ; il reste toujours au moins un administrateur actif.
- **Effets** : désactiver un compte ou réinitialiser son mot de passe ferme
  toutes ses sessions.
- **Pour chacun** : « Changer mon mot de passe » dans Mon espace
  (`/mot-de-passe`) ferme les autres sessions du compte.

Code : `packages/convex/convex/comptes.ts` (règles et tests),
`frontend/app/routes/admin_.comptes.*`.
