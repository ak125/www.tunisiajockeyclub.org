# Mise en ligne (étape M6)

Ce qui reste pour ouvrir le site, dans l'ordre. Les actions marquées
**Propriétaire** demandent le compte ou la signature du club : elles ne
peuvent pas être faites depuis le dépôt. Les autres sont prêtes dans le
dépôt et se lancent avec un mandat de mise en production.

## 1. Convex de production (Propriétaire, 5 minutes)

Recommandation : le **déploiement de production du projet Convex existant**
(`tunisia-jockey-club`), sur le plan gratuit. Il existe déjà avec le projet ;
rien à créer, rien à payer.

1. Tableau de bord Convex > projet `tunisia-jockey-club` > déploiement
   **Production** > Settings > Deploy Keys > générer une clé.
2. GitHub > dépôt > Settings > Secrets and variables > Actions > nouveau
   secret `CONVEX_PROD_DEPLOY_KEY`, coller la clé. Ne la donner à personne
   d'autre, ni dans une conversation.
3. Noter l'adresse du déploiement (`https://<nom>.convex.cloud`, affichée
   dans Settings) : c'est le `CONVEX_URL` du serveur web. Elle n'est pas
   secrète.

## 2. Clé de chiffrement des sauvegardes (Propriétaire, 5 minutes)

Recommandation : **age**, un outil libre et simple. La clé privée ne quitte
jamais le poste du responsable.

1. Installer age (Windows : `winget install FiloSottile.age`).
2. `age-keygen -o tjc-sauvegarde.key` : le fichier contient la clé privée
   et affiche la clé publique (`age1…`).
3. Garder `tjc-sauvegarde.key` en deux endroits sûrs hors ligne (clé USB,
   coffre). Sans elle, aucune sauvegarde n'est lisible.
4. GitHub > Settings > Secrets and variables > Actions > onglet
   **Variables** > `SAUVEGARDE_AGE_DESTINATAIRE` = la clé publique `age1…`.

Dès que les étapes 1 et 2 sont faites, l'export chiffré tourne chaque nuit.

## 3. Dépôt privé (Propriétaire, recommandé)

Le dépôt est public. Son historique contient encore des données
personnelles de l'ancien site et d'anciennes clés Supabase (projet
supprimé). Recommandation : GitHub > Settings > General > Danger Zone >
**Change visibility > Private**. Sur un compte gratuit, les workflows
privés ont 2 000 minutes par mois, assez pour ce projet.

## 4. Hébergement du serveur web (Propriétaire)

Le serveur ne garde aucune donnée : n'importe quel hôte Docker convient, et
en changer plus tard ne perd rien.

Recommandation : **une VM Oracle Cloud « Always Free »** (Ampere A1,
Ubuntu, 2 OCPU et 12 Go suffisent largement), région Europe (Paris ou
Marseille, la plus proche de Tunis). Gratuite et toujours allumée ;
l'inscription demande une carte bancaire pour vérification. Comparatif :
`docs/DOCKER.md`.

Ce qu'il faut ensuite, au choix du propriétaire :
- soit me donner un accès SSH à la VM pour installer Docker, le proxy HTTPS
  et le site ;
- soit lancer lui-même la procédure de `docs/LIVRAISON.md`, section 5.

## 5. Nom de domaine `.com` (Propriétaire)

Chez le registraire du domaine, une fois l'adresse IP de la VM connue :

| Type | Nom | Valeur |
|---|---|---|
| A | `@` | adresse IP publique de la VM |
| CNAME | `www` | le domaine `.com` lui-même |

Recommandation : garder le registraire actuel ; baisser le TTL à 300 s la
veille de la bascule. Le certificat HTTPS est obtenu automatiquement par le
proxy une fois le DNS propagé. Le `.org` peut ensuite rediriger vers le
`.com`, ou expirer.

## 6. Mentions légales (Club)

Identification du club, responsable de la publication, contact et hébergeur
(`/mentions-legales` les signale « à fournir »).

## 7. Mandat de mise en production (Propriétaire)

Un « oui » écrit pour, dans l'ordre :

1. **Fonctions en production** : workflow « Convex (production) », lancé
   depuis `main` avec la confirmation `PRODUCTION`.
2. **Premier administrateur** :
   `CONVEX_DEPLOY_KEY=prod:… npx convex run comptes:amorcer '{"identifiant":"…","nomAffiche":"…"}'`
   dans `packages/convex` ; le mot de passe provisoire s'affiche une fois.
3. **Import unique des données réelles** depuis la sauvegarde du
   18/12/2026, sur le poste qui la détient :
   `CONVEX_DEPLOY_KEY=prod:… node scripts/importer-sauvegarde.mjs <dossier> rapport.md`
   (dans `packages/convex`). Le script refuse toute autre clé que celle de
   production, rejoue sans doublon et termine par un rapprochement table par
   table. Points connus dans la sauvegarde : une personne sans nom ni
   écurie (rejetée), une course dont le classement commence à la 3ᵉ place.
   Les anciens écarts ne sont pas repris : les valeurs handicap se
   calculent à partir des courses officialisées sur le nouveau site.
4. **Premier export manuel** (workflow « Sauvegarde Convex », Run
   workflow) et vérification qu'il se déchiffre.
5. **Serveur web** sur l'hôte, puis bascule du DNS (`docs/LIVRAISON.md`).

Rien de cette section n'est lancé sans ce mandat.
