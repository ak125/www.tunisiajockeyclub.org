# Matrice métier de non-régression

Section 7 du plan socle. Chaque parcours est relié aux preuves qui tournent
en CI : tests unitaires (`*.spec.ts`, `*.test.ts`), tests du modèle Convex, recette HTTP (`scripts/recette.sh`)
et répétition de bascule (`scripts/repetition-bascule.sh`, workflow Docker).
Toutes les données sont fictives (préfixe `TEST`, domaine `example.invalid`).

Statuts :
- **Vérifié** : l'existant est prouvé par un test automatique en CI.
- **À vérifier** : une partie dépend d'une règle non confirmée par le club ou
  n'a qu'une vérification manuelle.
- **Évolution proposée** : le parcours n'existe pas dans le site actuel.
- **Hors périmètre** : sans objet pour ce site.

## Synthèse

| Parcours | Statut |
|---|---|
| Accueil et calendrier | Vérifié (accueil, liste, filtres) ; calendrier des réunions : évolution proposée |
| Course | Vérifié |
| Chevaux et entourage | Vérifié ; fiche propriétaire publique : évolution proposée |
| Résultats | Vérifié |
| Ratings | À vérifier (règles de conversion et d'arrondi du club) |
| Administration | Vérifié |
| Espace membre | Vérifié |
| Exports et statistiques | Statistiques vérifiées ; exports : hors périmètre (aucun export) |
| Panne de service | Vérifié |
| Navigation et référencement | Vérifié |
| Exploitation | Vérifié |

## Détail

### Accueil et calendrier

| Scénario | Preuve |
|---|---|
| Accueil avec données réelles, sans chiffre inventé | Recette : « Accueil », « Accueil sans chiffre inventé », « Accueil : dernier résultat réel », « Chiffres : chevaux comptés en base » |
| Journée sans course | `liste-courses.server.test.ts` : « liste vide : réponse normale, pas une panne » |
| Filtre et lien partagé | Recette : « Liste filtrée « terminées » », « Filtre : course à venir exclue » (filtre porté par l'URL `?statut=`) ; `liste-courses.server.test.ts` : « paramètres invalides ramenés à des valeurs sûres » |
| Ordre et date | `date-course.spec.ts` (date et heure de Tunis, passage de minuit) ; recette « API : date de départ renseignée » |
| Ouverture mobile | `e2e/pages-publiques.spec.ts` (workflow Docker) : 8 pages publiques à 390 et 1280 px, sans débordement, sans erreur JavaScript, sans violation axe grave ou critique |
| Calendrier par réunion | Évolution proposée : le site liste des courses, il n'a pas de page de réunion |

### Course

| Scénario | Preuve |
|---|---|
| Liste, détail, consultation directe | Recette : « Liste des courses », « Fiche course (HTML) », « Course absente » (404), « Ancienne adresse /courses/:id » (301) |
| Mêmes identifiants et chiffres en HTML et API | Recette : « Même course côté API », « API : même nom », « Fiche course : chevaux de l'API tous affichés » |
| Partants et résultat | `fiche-course.server.test.ts` : succès, ex æquo et disqualifié, « course terminée sans résultat publié : liste vide, pas de faux classement » |

### Chevaux et entourage

| Scénario | Preuve |
|---|---|
| Fiches cheval, jockey, entraîneur | Recette : « Fiche cheval », « Fiche jockey » ; `profils.spec.ts` : « fiche absente : 404 » |
| Champs privés protégés | Recette : « Fiche jockey sans e-mail », « API profil jockey sans e-mail » ; `profils.spec.ts` : « aucune coordonnée » |
| Propriétaire | Évolution proposée : pas de fiche publique de propriétaire |

### Résultats

| Scénario | Preuve |
|---|---|
| Non-partant | Convex `courses.test.ts` : « refuse une place pour un non-partant » ; `saisie.test.ts` : « un partant non classé n'a pas de place ; le classement reste cohérent » |
| Ex æquo, disqualification | Convex `courses.test.ts` : « accepte un ex æquo et saute la place suivante », « refuse un classement troué sans rien écrire » ; disqualification dans « après officialisation, la saisie est verrouillée et la correction tracée » |
| Correction officielle, antériorité | Convex `courses.test.ts` : « après officialisation, la saisie est verrouillée et la correction tracée » (motif obligatoire, décisions historisées) ; « seul l'administrateur corrige un résultat officiel ». Deux corrections simultanées : les mutations Convex sont sérialisables, l'une passe après l'autre |
| Annulation | Convex `saisie.test.ts` : « annuler puis rétablir une course programmée » ; `plan-du-site.controller.spec.ts` (courses annulées exclues du plan) |
| Classement incohérent à l'import | Convex `importation.test.ts` : « signale un classement incohérent sans le corriger » |

### Ratings

| Scénario | Preuve |
|---|---|
| Panne entre écritures | `enregistrement-rating.spec.ts` : « une panne entre deux écritures n'en valide aucune et remonte l'erreur » ; Convex : « un échec en cours d'approbation n'écrit rien » |
| Recalcul concurrent, réponse perdue | Convex `ratings.test.ts` : « deux approbations successives laissent un seul rating courant », « une deuxième approbation (réponse perdue) ne change rien » |
| Valeur absente | `profils.spec.ts` : « aucun rating : moyenne nulle, listes vides » |
| Arrondi | Convex : « refuse une valeur décimale (centièmes entiers) » ; `importation.test.ts` : « sans virgule flottante ni arrondi silencieux » |
| Conversion IFHA et règles d'arrondi | **À vérifier** : les règles du club ne sont pas fournies. Les ratings restent non publics tant qu'il ne les a pas validées |

### Administration

| Scénario | Preuve |
|---|---|
| Rôle insuffisant refusé côté serveur | Recette : sept contrôles « Membre : … refusé(e)s » et les contrôles « … sans session » ; Convex : « un membre ne peut pas saisir de course », « réservée aux opérateurs et administrateurs », « la liste et le journal sont réservés à l'administrateur » (chaque fonction appelle `exigerRole`) |
| Écriture depuis une origine étrangère | Recette : « Écriture depuis une origine étrangère » ; `droits.spec.ts` |
| Sans altération des données | La garde globale refuse avant que le contrôleur ne soit appelé (fonctionnement de NestJS) ; les tests de droits vérifient le refus de chaque route d'écriture |

### Espace membre

| Scénario | Preuve |
|---|---|
| Deux comptes, aucune donnée d'un autre | Recette : « Membre : son propre compte », « Membre : aucune donnée d'un autre compte ». Un membre n'a aucune route qui prend l'identifiant d'un autre compte |
| Déconnexion et session révoquée | Recette : « Déconnexion », « Session révoquée réutilisée » (401) |
| Expiration après changement de mot de passe | Convex `comptes.test.ts` : « changer son mot de passe ferme ses autres sessions, pas la sienne », « réinitialiser un mot de passe ferme les sessions… », « désactiver un compte ferme ses sessions » ; recette : « Session fermée réutilisée (anciens cookies) » |
| Mot de passe provisoire | `auth.server.test.ts` : « toute page privée renvoie vers le changement de mot de passe » |

### Exports et statistiques

| Scénario | Preuve |
|---|---|
| Statistiques de l'accueil | Recette : « Chiffres de l'accueil (API) », « Chiffres : chevaux comptés en base » ; `liste-courses.server.test.ts` : « chiffres absents ou douteux : pas de chiffres » |
| Statistiques de ratings | `profils.spec.ts` : « calculées sur les ratings enregistrés, sans valeur inventée » |
| Exports | Hors périmètre : le site n'a aucun export (les bibliothèques d'export inutilisées ont été retirées) |

### Panne de service

| Scénario | Preuve |
|---|---|
| Base indisponible puis rétablie | Workflow Docker : « Base indisponible puis rétablie » ; `supervision.spec.ts` : « base injoignable : reconnue (503) » |
| Panne et absence distinguées | `fiche-course.server.test.ts` et `profils.server.test.ts` : absence (404 sans nouvel essai), panne (503 après reprises), délai dépassé, récupération, réponse incohérente ; `liste-courses.server.test.ts` ; `api.server.test.ts` ; recette « Fiche cheval absente » |
| Aucun exemple présenté comme réel | Recette : « Supervision sans fausse donnée », « Accueil sans chiffre inventé » ; `supervision.spec.ts` : « sans fausses valeurs métier » |
| Plan du site en panne | `plan-du-site.server.test.ts` : 503 avec `Retry-After`, jamais de plan partiel |

### Navigation et référencement

| Scénario | Preuve |
|---|---|
| Anciennes URL | Recette : « Ancienne adresse /courses/:id » (301), pages de démonstration retirées (404) |
| Erreurs | Recette : « Page 404 en français », « Course absente » |
| Zones privées protégées | Recette : contrôles « … sans session » ; « robots.txt : espace admin fermé », « Plan du site : aucun espace privé » |
| Titres et plan du site | Recette : « Fiche course : titre propre », « Plan du site : course réelle » ; `meta.test.ts` |
| Navigation au clavier | `e2e/pages-publiques.spec.ts` : premier arrêt de tabulation, menu mobile ouvert et suivi à la touche Entrée, tableau du classement atteignable et défilable au clavier |

### Exploitation

| Scénario | Preuve |
|---|---|
| Nouvelle image, redémarrage | Workflow Docker : « Redémarrer sans migration implicite » ; répétition : bascule d'image puis recette complète |
| Restauration et retour avec correction récente | Répétition : sauvegarde D0, correction fictive après bascule, retour arrière, « correction retrouvée 2/2 » |
| Aucun effet rejoué en double | Convex : « rejouer l'import ne crée aucun doublon » ; « une deuxième approbation (réponse perdue) ne change rien » |

## Écarts restants

1. Ratings : conversion IFHA et règles d'arrondi, à valider par le club.
2. Évolutions proposées, à décider : calendrier par réunion, fiche publique
   de propriétaire.
