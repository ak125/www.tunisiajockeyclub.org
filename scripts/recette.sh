#!/bin/sh
# Matrice de recette HTTP (étape 09), sur données fictives uniquement.
#
#   RECETTE_URL=http://127.0.0.1:3000 RECETTE_MOT_DE_PASSE=... scripts/recette.sh
#
# Prérequis : jeu de démonstration backend/prisma/fixtures/demo.sql chargé, et
# RECETTE_MOT_DE_PASSE posé sur les comptes fictifs admin.test et membre.test
# (scripts/repetition-bascule.sh le fait dans une base jetable).
# Ne jamais lancer contre la production : les comptes *.test n'y existent pas.
set -u

URL=${RECETTE_URL:-http://127.0.0.1:3000}
MDP=${RECETTE_MOT_DE_PASSE:?RECETTE_MOT_DE_PASSE manquant}
HOTE=$(printf '%s' "$URL" | sed -E 's#^https?://##; s#/.*##')
COURSE=00000000-0000-4000-8006-000000000001
CHEVAL=00000000-0000-4000-8005-000000000001
JOCKEY=00000000-0000-4000-8004-000000000001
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
connexion() { # $1 e-mail, $2 jarre
  req -c "$2" -H 'Content-Type: application/json' -H "Origin: https://$HOTE" \
    -d "{\"email\":\"$1\",\"password\":\"$MDP\"}" "$URL/api/auth/login"
}

echo "| État | Contrôle | Attendu | Observé |"
echo "|---|---|---|---|"
# Public
controle "Accueil" 200 "$(req "$URL/")"
controle "Accueil sans chiffre inventé" non "$(grep -qE '4\.8M|2\.4M|\+15%|Revenus' "$TMP/corps" && echo oui || echo non)"
controle "Accueil sans paris ni pronostics" non "$(grep -qiE 'pronostic|paris intelligents' "$TMP/corps" && echo oui || echo non)"
controle "Accueil : dernier résultat réel" oui "$(contient 'TEST Prix Un')"
controle "Chiffres de l'accueil (API)" 200 "$(req "$URL/api/courses/chiffres")"
controle "Chiffres : chevaux comptés en base" oui "$(contient '"chevauxActifs":[1-9]')"
controle "Fiche course (HTML)" 200 "$(req "$URL/races/$COURSE")"
controle "Fiche course : nom réel affiché" oui "$(contient 'TEST Prix Un')"
controle "Même course côté API" 200 "$(req "$URL/api/courses/$COURSE")"
controle "API : même nom" oui "$(contient 'TEST Prix Un')"
# Mêmes chevaux en HTML et dans l'API (partants et arrivée).
CHEVAUX_API=$(grep -o '"horse":{"id":"[^"]*","name":"[^"]*"' "$TMP/corps" | sed 's/.*"name":"//; s/"$//' | sort -u)
req "$URL/races/$COURSE" >/dev/null
MANQUANTS=$(printf '%s\n' "$CHEVAUX_API" | while IFS= read -r nom; do [ -n "$nom" ] && ! grep -qF "$nom" "$TMP/corps" && echo "$nom"; done | grep -c .)
controle "Fiche course : chevaux de l'API tous affichés ($(printf '%s\n' "$CHEVAUX_API" | grep -c .))" 0 "$MANQUANTS"
controle "Course absente" 404 "$(req "$URL/races/$ABSENT")"
controle "Liste des courses" 200 "$(req "$URL/courses")"
controle "Liste : course réelle affichée" oui "$(contient 'TEST Prix Un')"
controle "Liste filtrée « terminées »" 200 "$(req "$URL/courses?statut=terminees")"
controle "Filtre : course à venir exclue" non "$(contient 'TEST Prix Deux')"
controle "API : date de départ renseignée" non "$(req "$URL/api/courses" >/dev/null; contient '"date":null')"
controle "Ancienne adresse /courses/:id" 301 "$(req "$URL/courses/$COURSE")"
controle "Fiche course : titre propre" oui "$(req "$URL/races/$COURSE" >/dev/null; contient '<title>TEST Prix Un | Tunisia Jockey Club</title>')"
controle "robots.txt" 200 "$(req "$URL/robots.txt")"
controle "robots.txt : espace admin fermé" oui "$(contient '^Disallow: /admin$')"
controle "Plan du site" 200 "$(req "$URL/sitemap.xml")"
controle "Plan du site : course réelle" oui "$(contient "/races/$COURSE</loc>")"
controle "Plan du site : aucun espace privé" non "$(grep -qE '/(admin|dashboard|login)' "$TMP/corps" && echo oui || echo non)"
controle "Manifeste sans mention non vérifiée" non "$(req "$URL/site.webmanifest" >/dev/null; grep -qE '1888|IFHA' "$TMP/corps" && echo oui || echo non)"
controle "Ancienne page de démo retirée" 404 "$(req "$URL/ux-demo-simple.html")"
controle "Page de démonstration retirée (/profile)" 404 "$(req "$URL/profile")"
controle "Page 404 en français" oui "$(contient 'Page introuvable')"
controle "Mentions légales sans identifiant inventé" non "$(req "$URL/mentions-legales" >/dev/null; contient '1888')"
controle "Fiche cheval" 200 "$(req "$URL/horse/$CHEVAL")"
controle "Fiche cheval : titre propre" oui "$(contient '<title>TEST Alpha | Tunisia Jockey Club</title>')"
controle "Fiche cheval absente" 404 "$(req "$URL/horse/$ABSENT")"
controle "Fiche cheval absente : message clair" oui "$(contient 'Cheval introuvable')"
controle "Fiche jockey" 200 "$(req "$URL/jockey/$JOCKEY")"
controle "Fiche jockey sans e-mail" non "$(contient '@')"
controle "API profil jockey sans e-mail" non "$(req "$URL/api/profils/jockeys/$JOCKEY" >/dev/null; contient '@')"
# Zones privées sans session
controle "Espace membre sans session" 302 "$(req "$URL/dashboard")"
controle "API session sans cookie" 401 "$(req "$URL/api/auth/moi")"
controle "API suivi sans session" 401 "$(req "$URL/api/dashboard/data")"
controle "Ratings non publiés : refusés sans session" 401 "$(req "$URL/api/ratings/list")"
controle "Saisie des courses sans session" 302 "$(req "$URL/admin/courses")"
controle "API de saisie sans session" 401 "$(req "$URL/api/admin/courses")"
controle "Fiches sans session" 302 "$(req "$URL/admin/referentiels/chevaux")"
controle "Pas de serveur WebSocket ouvert" 404 "$(req "$URL/socket.io/?EIO=4&transport=polling")"
controle "Ancienne route /api/api/events retirée" 404 "$(req "$URL/api/api/events/notifications")"
controle "Comptes sans session" 401 "$(req "$URL/api/admin/comptes")"
controle "Mot de passe sans session" 302 "$(req "$URL/mot-de-passe")"
controle "API des fiches sans session" 401 "$(req "$URL/api/admin/referentiels/chevaux")"
# Membre
controle "Connexion membre" 200 "$(connexion membre.test@example.invalid "$TMP/membre")"
controle "Membre : espace membre" 200 "$(req -b "$TMP/membre" "$URL/dashboard")"
controle "Membre : son propre compte" oui "$(req -b "$TMP/membre" "$URL/api/auth/moi" >/dev/null; contient 'membre.test@example.invalid')"
controle "Membre : aucune donnée d'un autre compte" non "$(contient 'admin.test@example.invalid')"
controle "Membre : ratings refusés" 403 "$(req -b "$TMP/membre" "$URL/api/ratings/list")"
controle "Membre : API de suivi refusée" 403 "$(req -b "$TMP/membre" "$URL/api/dashboard/data")"
controle "Membre : administration refusée" 403 "$(req -b "$TMP/membre" "$URL/admin")"
controle "Membre : saisie des courses refusée" 403 "$(req -b "$TMP/membre" "$URL/api/admin/courses")"
controle "Membre : fiches refusées" 403 "$(req -b "$TMP/membre" "$URL/api/admin/referentiels/jockeys")"
controle "Membre : comptes refusés" 403 "$(req -b "$TMP/membre" "$URL/api/admin/comptes")"
controle "Membre : page mot de passe" 200 "$(req -b "$TMP/membre" "$URL/mot-de-passe")"
controle "Membre : calcul de rating refusé" 403 "$(req -b "$TMP/membre" -X POST -H "Origin: https://$HOTE" "$URL/api/rating/ifha/calculate/$CHEVAL")"
controle "Écriture depuis une origine étrangère" 403 "$(req -b "$TMP/membre" -X POST -H 'Origin: https://pirate.example' "$URL/api/auth/logout")"
controle "Déconnexion" 200 "$(req -b "$TMP/membre" -X POST -H "Origin: https://$HOTE" "$URL/api/auth/logout")"
controle "Session révoquée réutilisée" 401 "$(req -b "$TMP/membre" "$URL/api/auth/moi")"
# Administrateur
controle "Connexion admin" 200 "$(connexion admin.test@example.invalid "$TMP/admin")"
controle "Admin : administration" 200 "$(req -b "$TMP/admin" "$URL/admin")"
controle "Admin : supervision affichée" oui "$(contient 'Supervision')"
controle "Admin : ratings en base" 200 "$(req -b "$TMP/admin" "$URL/api/ratings/list")"
controle "Admin : calcul de rating" 201 "$(req -b "$TMP/admin" -X POST -H "Origin: https://$HOTE" "$URL/api/rating/ifha/calculate/$CHEVAL")"
controle "Admin : supervision" 200 "$(req -b "$TMP/admin" "$URL/api/monitoring/alertes")"
controle "Supervision sans fausse donnée" non "$(contient 'Fallback')"
controle "Admin : saisie des courses" 200 "$(req -b "$TMP/admin" "$URL/admin/courses")"
controle "Saisie : course réelle listée" oui "$(contient 'TEST Prix Un')"
controle "Admin : fiche de saisie" 200 "$(req -b "$TMP/admin" "$URL/admin/courses/$COURSE")"
controle "Admin : liste des chevaux" 200 "$(req -b "$TMP/admin" "$URL/admin/referentiels/chevaux")"
controle "Admin : nouveau jockey" 200 "$(req -b "$TMP/admin" "$URL/admin/referentiels/jockeys/nouveau")"
controle "Admin : type de fiche inconnu" 404 "$(req -b "$TMP/admin" "$URL/admin/referentiels/inconnu")"
controle "Admin : comptes" 200 "$(req -b "$TMP/admin" "$URL/admin/comptes")"
controle "Admin : nouveau compte" 200 "$(req -b "$TMP/admin" "$URL/admin/comptes/nouveau")"

echo
if [ "$KO" -eq 0 ]; then echo "Recette : tous les contrôles sont conformes."; else echo "Recette : $KO contrôle(s) non conforme(s)."; fi
[ "$KO" -eq 0 ]
