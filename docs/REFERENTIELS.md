# Chevaux, licenciés et hippodromes (Convex)

Opérateurs et administrateurs : `/admin/referentiels`.

- **Chevaux** : nom, sexe, robe, naissance, origine, statut.
- **Licenciés** : une personne peut tenir plusieurs licences (jockey,
  apprenti, entraîneur, propriétaire), chacune avec son numéro, sa saison et
  son statut. Les couleurs sont propres aux propriétaires.
- **Hippodromes** : nom, code, pistes (plat, obstacle).
- Aucune fiche ne se supprime, car une course peut la citer : on la désactive.
- Les doublons (numéro de licence, code d'hippodrome) sont refusés avec un
  message.

Code : `packages/convex/convex/referentiels.ts` (règles et tests),
`frontend/app/routes/admin_.referentiels.*`.
