#!/bin/sh
# Sauvegarde PostgreSQL de Tunisia Jockey Club.
#
# Lancée par le service « sauvegarde » de docker-compose.yml :
#   docker compose --env-file .env.docker --profile sauvegarde run --rm sauvegarde
# (à planifier chaque nuit avec cron sur l'hôte, voir docs/EXPLOITATION.md).
#
#   sauvegarde.sh            → dump, vérification, rotation, état
#   sauvegarde.sh verifier   → restaure le dernier dump dans une base jetable
#                              et compare le nombre de lignes par table
#
# L'état (etat.json) est lu par la supervision : aucune donnée personnelle,
# seulement date, réussite et taille.
set -eu

DOSSIER=${SAUVEGARDE_DOSSIER:-/sauvegardes}
GARDER=${SAUVEGARDE_GARDER:-14}
BASE=${PGDATABASE:-tjc}
ETAT="$DOSSIER/etat.json"

ecrire_etat() { # $1 reussie (true|false), $2 taille, $3 fichier
  tmp="$ETAT.tmp"
  printf '{"debut":"%s","fin":"%s","reussie":%s,"tailleOctets":%s,"fichier":"%s"}\n' \
    "$DEBUT" "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "$1" "$2" "$3" > "$tmp"
  mv "$tmp" "$ETAT"
}

sauvegarder() {
  DEBUT=$(date -u +%Y-%m-%dT%H:%M:%SZ)
  nom="tjc-$(date -u +%Y%m%dT%H%M%SZ).dump"
  partiel="$DOSSIER/.$nom.partiel"
  trap 'rm -f "$partiel"; ecrire_etat false 0 "$nom"; echo "Sauvegarde en échec." >&2' EXIT
  pg_dump --format=custom --no-owner --file="$partiel" "$BASE"
  # Un dump illisible ne compte pas comme une sauvegarde.
  pg_restore --list "$partiel" > /dev/null
  mv "$partiel" "$DOSSIER/$nom"
  taille=$(wc -c < "$DOSSIER/$nom" | tr -d ' ')
  trap - EXIT
  ecrire_etat true "$taille" "$nom"
  # Rotation : on garde les $GARDER plus récents.
  ls -1t "$DOSSIER"/tjc-*.dump 2>/dev/null | tail -n +"$((GARDER + 1))" | while read -r vieux; do rm -f "$vieux"; done
  echo "Sauvegarde réussie : $nom ($taille octets)."
}

verifier() {
  dernier=$(ls -1t "$DOSSIER"/tjc-*.dump 2>/dev/null | head -n 1)
  [ -n "$dernier" ] || { echo "Aucun dump à vérifier." >&2; exit 1; }
  verif="${BASE}_verif_$$"
  trap 'dropdb --if-exists "$verif" >/dev/null 2>&1 || true' EXIT
  createdb "$verif"
  pg_restore --no-owner --exit-on-error --dbname="$verif" "$dernier"
  compter() { # comptage exact, table par table
    psql -At -d "$1" -c "SELECT tablename FROM pg_tables WHERE schemaname='public' ORDER BY 1" |
      while read -r t; do printf '%s %s\n' "$t" "$(psql -At -d "$1" -c "SELECT count(*) FROM \"$t\"")"; done
  }
  compter "$BASE" > /tmp/source.txt
  compter "$verif" > /tmp/copie.txt
  if diff -u /tmp/source.txt /tmp/copie.txt; then
    echo "Restauration vérifiée : $(basename "$dernier"), $(wc -l < /tmp/copie.txt | tr -d ' ') tables identiques."
  else
    echo "Écarts entre la base et le dernier dump (écritures depuis la sauvegarde ?)." >&2
    exit 1
  fi
}

mkdir -p "$DOSSIER"
case "${1:-sauvegarder}" in
  sauvegarder) sauvegarder ;;
  verifier) verifier ;;
  *) echo "Usage : sauvegarde.sh [sauvegarder|verifier]" >&2; exit 2 ;;
esac
