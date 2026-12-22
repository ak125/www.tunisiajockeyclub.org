#!/bin/sh
# Répétition chronométrée d'une bascule et d'un retour arrière, sur une pile
# Docker ISOLÉE et des données fictives uniquement.
#
#   ENV_FILE=/tmp/env.docker TJC_IMAGE=<candidat> [TJC_IMAGE_PRECEDENTE=<image>] \
#     RECETTE_MOT_DE_PASSE=<mot de passe des comptes test-*> scripts/repetition-bascule.sh
#
# Depuis l'étape M5, l'application ne garde aucune donnée : tout est dans
# Convex. Basculer ou revenir en arrière ne fait que changer d'image ; les
# données ne bougent pas. Leur sauvegarde et leur restauration relèvent de
# l'export Convex (docs/EXPLOITATION.md).
#
# Prérequis : pile démarrée (convex, app), Convex de test rempli
# (demo:remplir, demo:comptesRecette).
# Déroulé :
#   1. recette sur la version en place ;
#   2. bascule vers l'image candidate (indisponibilité mesurée) + recette ;
#   3. correction fictive saisie après la bascule, par l'administration ;
#   4. retour à l'image précédente + recette, et vérification que la
#      correction est conservée.
set -eu

: "${ENV_FILE:?ENV_FILE manquant}"
: "${TJC_IMAGE:?TJC_IMAGE (image candidate) manquant}"
: "${RECETTE_MOT_DE_PASSE:?RECETTE_MOT_DE_PASSE manquant (comptes de recette Convex)}"
PRECEDENTE=${TJC_IMAGE_PRECEDENTE:-$TJC_IMAGE}
CANDIDAT=$TJC_IMAGE
URL=${RECETTE_URL:-http://127.0.0.1:3000}
HOTE=$(printf '%s' "$URL" | sed -E 's#^https?://##; s#/.*##')
C="docker compose --env-file $ENV_FILE"
export RECETTE_MOT_DE_PASSE RECETTE_URL=$URL
TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT
t0=$(date +%s)
etape() { echo; echo "### $1 (t+$(( $(date +%s) - t0 )) s)"; }
attendre_pret() { # $1 : instant de la coupure ; affiche l'indisponibilité
  debut=$1
  i=0; until [ "$(curl -s -o /dev/null -w '%{http_code}' "$URL/api/monitoring/ready")" = 200 ]; do
    i=$((i + 1)); [ "$i" -lt 120 ] || { echo "Application non prête après 120 s" >&2; exit 1; }; sleep 1
  done
  echo "Prête après $(( $(date +%s) - debut )) s."
}
req() { curl -s -o "$TMP/corps" -w '%{http_code}' -H 'X-Forwarded-Proto: https' "$@"; }
connexion_admin() {
  rm -f "$TMP/admin"
  code=$(req -c "$TMP/admin" -H "Origin: https://$HOTE" --data-urlencode "identifiant=test-administrateur" \
    --data-urlencode "password=$RECETTE_MOT_DE_PASSE" "$URL/login")
  [ "$code" = 302 ] || { echo "Connexion administrateur refusée ($code)." >&2; exit 1; }
}

echo "## Répétition de bascule"
echo "Image précédente : \`$(docker image inspect "$PRECEDENTE" --format '{{.Id}}')\`"
echo "Image candidate : \`$(docker image inspect "$CANDIDAT" --format '{{.Id}}')\`"

etape "1. Recette sur la version en place"
scripts/recette.sh

etape "2. Bascule vers l'image candidate"
coupure=$(date +%s)
TJC_IMAGE=$CANDIDAT $C up -d --no-deps --force-recreate app >/dev/null 2>&1
attendre_pret "$coupure"
scripts/recette.sh

etape "3. Correction fictive saisie après la bascule"
CODE="TSTC$(date +%s | tail -c 5)"
connexion_admin
code=$(req -b "$TMP/admin" -c "$TMP/admin" -H "Origin: https://$HOTE" \
  --data-urlencode "nom=TEST Correction $CODE" --data-urlencode "code=$CODE" --data-urlencode "pistePlat=on" \
  "$URL/admin/referentiels/hippodromes/nouveau")
[ "$code" = 302 ] || { echo "Correction refusée ($code)." >&2; exit 1; }
echo "Correction $CODE : 1 hippodrome fictif créé dans Convex."

etape "4. Retour à l'image précédente"
debut_retour=$(date +%s)
TJC_IMAGE=$PRECEDENTE $C up -d --no-deps --force-recreate app >/dev/null 2>&1
attendre_pret "$debut_retour"
echo "Retour arrière effectué en $(( $(date +%s) - debut_retour )) s."
scripts/recette.sh
connexion_admin
req -b "$TMP/admin" "$URL/admin/referentiels/hippodromes" >/dev/null
grep -q "$CODE" "$TMP/corps" || { echo "Correction $CODE perdue après le retour arrière." >&2; exit 1; }
echo "Correction $CODE retrouvée après le retour arrière."

echo
echo "Répétition terminée en $(( $(date +%s) - t0 )) s."
