#!/bin/sh
# Matrice de recette HTTP (étape 09), sur données fictives uniquement.
#
#   RECETTE_URL=http://127.0.0.1:3000 RECETTE_MOT_DE_PASSE=... scripts/recette.sh
#
# Prérequis : jeu de démonstration backend/prisma/fixtures/demo.sql chargé
# (ratings, jusqu'à M4), et, dans le Convex de test, les données demo:remplir
# (anciens identifiants stables, voir convex/demo.ts) et les comptes fictifs
# test-membre et test-administrateur créés par demo:comptesRecette avec
# RECETTE_MOT_DE_PASSE (voir .github/workflows/docker.yml).
# Ne jamais lancer contre la production : les comptes test-* n'y existent pas.
set -u

URL=${RECETTE_URL:-http://127.0.0.1:3000}
MDP=${RECETTE_MOT_DE_PASSE:?RECETTE_MOT_DE_PASSE manquant}
HOTE=$(printf '%s' "$URL" | sed -E 's#^https?://##; s#/.*##')
COURSE=00000000-0000-4000-8006-000000000001
CHEVAL=00000000-0000-4000-8005-000000000001
JOCKEY=00000000-0000-4000-8004-000000000001
ENTRAINEUR=00000000-0000-4000-8003-000000000001
ABSENT=00000000-0000-4000-8006-0000000000ff
TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT
KO=0

# Le cookie de session est « Secure » en production : on se présente comme
# derrière le proxy HTTPS.
req() { curl -s -o "$TMP/corps" -w '%{http_code}' -H 'X-Forwarded-Proto: https' "$@"; }
controle() { # $1 libellé, $2 attendu, $3 observé
  if [ "$2" = "$3" ]; then echo "| OK | $1 | $2 | $3 |"; else echo "| KO | $1 | $2 | $3 |"; KO=$((KO + 1)); fi
}
contient() { grep -q "$1" "$TMP/corps" && echo oui || echo non; }
connexion() { # $1 identifiant, $2 jarre : formulaire de connexion (session Convex)
  req -c "$2" -H "Origin: https://$HOTE" --data-urlencode "identifiant=$1" --data-urlencode "password=$MDP" "$URL/login"
}
# Envoi d'un formulaire au nom d'une session ($1 jarre, $2 chemin, reste : champs).
envoi() { j=$1; c=$2; shift 2; req -b "$j" -c "$j" -H "Origin: https://$HOTE" "$@" "$URL$c"; }

echo "| État | Contrôle | Attendu | Observé |"
echo "|---|---|---|---|"
# Public
controle "Accueil" 200 "$(req "$URL/")"
controle "Accueil sans chiffre inventé" non "$(grep -qE '4\.8M|2\.4M|\+15%|Revenus' "$TMP/corps" && echo oui || echo non)"
controle "Accueil sans paris ni pronostics" non "$(grep -qiE 'pronostic|paris intelligents' "$TMP/corps" && echo oui || echo non)"
controle "Accueil : dernier résultat réel" oui "$(contient 'TEST Prix de démonstration')"
controle "Accueil : chiffres calculés" oui "$(contient 'Chevaux actifs')"
controle "Fiche course (HTML)" 200 "$(req "$URL/races/$COURSE")"
controle "Fiche course : nom réel affiché" oui "$(contient 'TEST Prix de démonstration')"
controle "Fiche course : gagnant officiel affiché" oui "$(contient 'TEST Étoile')"
controle "Fiche course : non-partant hors classement" non "$(contient 'TEST Oasis')"
controle "Course absente" 404 "$(req "$URL/races/$ABSENT")"
controle "Liste des courses" 200 "$(req "$URL/courses")"
controle "Liste : course réelle affichée" oui "$(contient 'TEST Prix de démonstration')"
controle "Liste filtrée « terminées »" 200 "$(req "$URL/courses?statut=terminees")"
controle "Filtre : course à venir exclue" non "$(contient 'TEST Prix à venir')"
controle "Liste : date de départ affichée" non "$(req "$URL/courses" >/dev/null; contient 'Date non communiquée')"
controle "Ancienne adresse /courses/:id" 301 "$(req "$URL/courses/$COURSE")"
controle "Fiche course : titre propre" oui "$(req "$URL/races/$COURSE" >/dev/null; contient '<title>TEST Prix de démonstration | Tunisia Jockey Club</title>')"
controle "robots.txt" 200 "$(req "$URL/robots.txt")"
controle "robots.txt : espace admin fermé" oui "$(contient '^Disallow: /admin$')"
controle "Plan du site" 200 "$(req "$URL/sitemap.xml")"
controle "Plan du site : courses, chevaux et licenciés" oui "$(grep -q '/races/' "$TMP/corps" && grep -q '/horse/' "$TMP/corps" && grep -q '/jockey/' "$TMP/corps" && grep -q '/trainer/' "$TMP/corps" && echo oui || echo non)"
controle "Plan du site : aucun espace privé" non "$(grep -qE '/(admin|dashboard|login)' "$TMP/corps" && echo oui || echo non)"
controle "Manifeste sans mention non vérifiée" non "$(req "$URL/site.webmanifest" >/dev/null; grep -qE '1888|IFHA' "$TMP/corps" && echo oui || echo non)"
controle "Ancienne page de démo retirée" 404 "$(req "$URL/ux-demo-simple.html")"
controle "Page de démonstration retirée (/profile)" 404 "$(req "$URL/profile")"
controle "Page 404 en français" oui "$(contient 'Page introuvable')"
controle "Mentions légales sans identifiant inventé" non "$(req "$URL/mentions-legales" >/dev/null; contient '1888')"
controle "Fiche cheval" 200 "$(req "$URL/horse/$CHEVAL")"
controle "Fiche cheval : titre propre" oui "$(contient '<title>TEST Étoile | Tunisia Jockey Club</title>')"
controle "Fiche cheval : valeur handicap affichée" oui "$(contient 'Valeur handicap')"
controle "Fiche cheval : victoire comptée" oui "$(contient 'TEST Prix de démonstration')"
controle "Fiche cheval absente" 404 "$(req "$URL/horse/$ABSENT")"
controle "Fiche cheval absente : message clair" oui "$(contient 'Cheval introuvable')"
controle "Fiche jockey" 200 "$(req "$URL/jockey/$JOCKEY")"
controle "Fiche jockey : nom réel" oui "$(contient 'TEST Jockey Un')"
controle "Fiche jockey sans e-mail ni numéro de licence" non "$(grep -qE '@|TEST-J-' "$TMP/corps" && echo oui || echo non)"
controle "Fiche entraîneur" 200 "$(req "$URL/trainer/$ENTRAINEUR")"
controle "Fiche entraîneur : chevaux entraînés" oui "$(contient 'TEST Sirocco')"
controle "Licence de jockey refusée comme entraîneur" 404 "$(req "$URL/trainer/$JOCKEY")"
# Anciennes API publiques de NestJS remplacées par Convex (étape M3) : retirées.
controle "Ancienne API des courses retirée" 404 "$(req "$URL/api/courses")"
controle "Ancienne API des fiches publiques retirée" 404 "$(req "$URL/api/profils/chevaux/$CHEVAL")"
controle "Ancienne API du plan du site retirée" 404 "$(req "$URL/api/plan-du-site")"
controle "Ancienne API des chevaux retirée" 404 "$(req "$URL/api/horses")"
# Zones privées sans session
controle "Espace membre sans session" 302 "$(req "$URL/dashboard")"
controle "Ancienne API des ratings retirée" 404 "$(req "$URL/api/ratings/list")"
controle "Saisie des courses sans session" 302 "$(req "$URL/admin/courses")"
controle "Fiches sans session" 302 "$(req "$URL/admin/referentiels/chevaux")"
controle "Comptes sans session" 302 "$(req "$URL/admin/comptes")"
controle "Mot de passe sans session" 302 "$(req "$URL/mot-de-passe")"
controle "Pas de serveur WebSocket ouvert" 404 "$(req "$URL/socket.io/?EIO=4&transport=polling")"
controle "Ancienne route /api/api/events retirée" 404 "$(req "$URL/api/api/events/notifications")"
# Anciennes API de NestJS remplacées par Convex (étape M2) : retirées.
controle "Ancienne connexion de l'API retirée" 404 "$(req -X POST -H "Origin: https://$HOTE" "$URL/api/auth/login")"
controle "Ancienne API des comptes retirée" 404 "$(req "$URL/api/admin/comptes")"
controle "Ancienne API de saisie retirée" 404 "$(req "$URL/api/admin/courses")"
controle "Ancienne API des fiches retirée" 404 "$(req "$URL/api/admin/referentiels/chevaux")"
controle "Mauvais mot de passe refusé" 401 "$(MDP=faux-mot-de-passe-de-test connexion test-membre "$TMP/rien")"
# Membre
controle "Connexion membre" 302 "$(connexion test-membre "$TMP/membre")"
controle "Connexion : cookies de session httpOnly" oui "$(grep -q '#HttpOnly_' "$TMP/membre" && echo oui || echo non)"
controle "Membre : espace membre" 200 "$(req -b "$TMP/membre" -c "$TMP/membre" "$URL/dashboard")"
controle "Membre : son propre compte" oui "$(contient 'test-membre')"
controle "Membre : aucune donnée d'un autre compte" non "$(contient 'test-administrateur')"
controle "Membre : administration refusée" 403 "$(req -b "$TMP/membre" "$URL/admin")"
controle "Membre : saisie des courses refusée" 403 "$(req -b "$TMP/membre" "$URL/admin/courses")"
controle "Membre : fiches refusées" 403 "$(req -b "$TMP/membre" "$URL/admin/referentiels/jockeys")"
controle "Membre : comptes refusés" 403 "$(req -b "$TMP/membre" "$URL/admin/comptes")"
controle "Membre : page mot de passe" 200 "$(req -b "$TMP/membre" "$URL/mot-de-passe")"
cp "$TMP/membre" "$TMP/membre-avant"
controle "Écriture depuis une origine étrangère" 403 "$(req -b "$TMP/membre" -X POST -H 'Origin: https://pirate.example' "$URL/logout")"
controle "Déconnexion" 302 "$(envoi "$TMP/membre" /logout -X POST)"
controle "Après déconnexion : espace fermé" 302 "$(req -b "$TMP/membre" "$URL/dashboard")"
controle "Session fermée réutilisée (anciens cookies)" 302 "$(req -b "$TMP/membre-avant" "$URL/dashboard")"
# Administrateur
controle "Connexion admin" 302 "$(connexion test-administrateur "$TMP/admin")"
controle "Admin : administration" 200 "$(req -b "$TMP/admin" -c "$TMP/admin" "$URL/admin")"
controle "Admin : supervision affichée" oui "$(contient 'Supervision')"
controle "Supervision sans fausse donnée" non "$(contient 'Fallback')"
controle "Admin : saisie des courses" 200 "$(req -b "$TMP/admin" -c "$TMP/admin" "$URL/admin/courses")"
controle "Saisie : course fictive listée" oui "$(contient 'TEST')"
COURSE_CONVEX=$(grep -o 'href="/admin/courses/[a-z0-9]*"' "$TMP/corps" | grep -v nouvelle | head -n 1 | sed 's#.*/##; s#"##')
controle "Admin : fiche de saisie" 200 "$(req -b "$TMP/admin" -c "$TMP/admin" "$URL/admin/courses/$COURSE_CONVEX")"
controle "Admin : fiche de saisie inconnue" 404 "$(req -b "$TMP/admin" "$URL/admin/courses/inconnue")"
controle "Admin : liste des chevaux" 200 "$(req -b "$TMP/admin" -c "$TMP/admin" "$URL/admin/referentiels/chevaux")"
controle "Admin : nouveau jockey" 200 "$(req -b "$TMP/admin" "$URL/admin/referentiels/jockeys/nouveau")"
controle "Admin : type de fiche inconnu" 404 "$(req -b "$TMP/admin" "$URL/admin/referentiels/inconnu")"
controle "Admin : comptes" 200 "$(req -b "$TMP/admin" -c "$TMP/admin" "$URL/admin/comptes")"
controle "Comptes : membre fictif listé" oui "$(contient 'test-membre')"
controle "Admin : nouveau compte" 200 "$(req -b "$TMP/admin" "$URL/admin/comptes/nouveau")"
# Écriture réelle dans Convex, au nom de l'administrateur.
HIPPO="TST$(date +%s | tail -c 5)"
controle "Admin : création d'un hippodrome" 302 "$(envoi "$TMP/admin" /admin/referentiels/hippodromes/nouveau \
  --data-urlencode "nom=TEST Hippodrome $HIPPO" --data-urlencode "code=$HIPPO" --data-urlencode "pistePlat=on")"
controle "Hippodrome créé visible" oui "$(req -b "$TMP/admin" "$URL/admin/referentiels/hippodromes" >/dev/null; contient "$HIPPO")"
controle "Code en double refusé avec un message" oui "$(envoi "$TMP/admin" /admin/referentiels/hippodromes/nouveau \
  --data-urlencode "nom=TEST Doublon" --data-urlencode "code=$HIPPO" --data-urlencode "pistePlat=on" >/dev/null; contient 'déjà pris')"

echo
if [ "$KO" -eq 0 ]; then echo "Recette : tous les contrôles sont conformes."; else echo "Recette : $KO contrôle(s) non conforme(s)."; fi
[ "$KO" -eq 0 ]
