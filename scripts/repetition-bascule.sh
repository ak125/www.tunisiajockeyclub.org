#!/bin/sh
# Répétition chronométrée d'une bascule et d'un retour arrière (étape 09),
# sur une pile Docker ISOLÉE et des données fictives uniquement.
#
#   ENV_FILE=/tmp/env.docker TJC_IMAGE=<candidat> [TJC_IMAGE_PRECEDENTE=<image>] \
#     RECETTE_MOT_DE_PASSE=<mot de passe des comptes test-*> scripts/repetition-bascule.sh
#
# Prérequis : pile démarrée (postgres, redis, convex, app), migrée, jeu
# demo.sql chargé ; Convex de test rempli (demo:remplir, demo:comptesRecette).
# Déroulé :
#   1. recette sur la version en place ;
#   2. sauvegarde avant bascule (D0) ;
#   3. bascule vers l'image candidate (indisponibilité mesurée) + recette ;
#   4. correction fictive saisie après la bascule ;
#   5. retour arrière complet : écritures suspendues (application arrêtée),
#      base restaurée depuis D0 dans une base neuve, écritures postérieures à
#      la bascule rapprochées ligne à ligne, image précédente remise en
#      service, recette, et vérification que la correction est conservée.
# Refuse de tourner si la base contient autre chose que les données fictives.
set -eu

: "${ENV_FILE:?ENV_FILE manquant}"
: "${TJC_IMAGE:?TJC_IMAGE (image candidate) manquant}"
PRECEDENTE=${TJC_IMAGE_PRECEDENTE:-$TJC_IMAGE}
CANDIDAT=$TJC_IMAGE
URL=${RECETTE_URL:-http://127.0.0.1:3000}
C="docker compose --env-file $ENV_FILE"
SQL() { $C exec -T postgres psql -U tjc -v ON_ERROR_STOP=1 -At "$@"; }
t0=$(date +%s)
etape() { echo; echo "### $1 (t+$(( $(date +%s) - t0 )) s)"; }
attendre_pret() { # $1 : instant de la coupure ; affiche l'indisponibilité
  debut=${1:-$(date +%s)}
  i=0; until [ "$(curl -s -o /dev/null -w '%{http_code}' "$URL/api/monitoring/ready")" = 200 ]; do
    i=$((i + 1)); [ "$i" -lt 120 ] || { echo "Application non prête après 120 s" >&2; exit 1; }; sleep 1
  done
  echo "Prête après $(( $(date +%s) - debut )) s."
}

# Garde-fou : uniquement une base de démonstration.
reels=$(SQL -d tjc -c "SELECT count(*) FROM users WHERE email NOT LIKE '%@example.invalid'")
[ "$reels" = 0 ] || { echo "Base avec $reels compte(s) réel(s) : répétition refusée." >&2; exit 1; }

# Comptes de recette dans le Convex de test (demo:comptesRecette), créés par
# le workflow avec ce mot de passe jetable, jamais affiché. Convex n'est pas
# touché par la bascule ni par le retour arrière de l'application : ses
# données suivent leur propre sauvegarde (docs/EXPLOITATION.md).
: "${RECETTE_MOT_DE_PASSE:?RECETTE_MOT_DE_PASSE manquant (comptes de recette Convex)}"
export RECETTE_MOT_DE_PASSE RECETTE_URL=$URL

echo "## Répétition de bascule"
echo "Image précédente : \`$(docker image inspect "$PRECEDENTE" --format '{{.Id}}')\`"
echo "Image candidate : \`$(docker image inspect "$CANDIDAT" --format '{{.Id}}')\`"
echo "Schéma : $(SQL -d tjc -c "SELECT count(*)||' migration(s), dernière '||max(migration_name) FROM _prisma_migrations")"

etape "1. Recette sur la version en place"
scripts/recette.sh

doubles=$(SQL -d tjc -c "SELECT count(*) FROM (SELECT horse_id FROM horse_ratings WHERE is_current GROUP BY horse_id HAVING count(*) > 1) x")
echo "Chevaux avec plus d'un rating courant : $doubles."
[ "$doubles" = 0 ]

etape "2. Sauvegarde avant bascule (D0)"
$C --profile sauvegarde run --rm -T sauvegarde 2>/dev/null | tail -n 1
D0=$($C exec -T app sh -c 'ls -1t /sauvegardes/tjc-*.dump | head -n 1')
echo "D0 = $(basename "$D0")"

etape "3. Bascule vers l'image candidate"
coupure=$(date +%s)
TJC_IMAGE=$CANDIDAT $C up -d --no-deps --force-recreate app >/dev/null 2>&1
attendre_pret "$coupure"
scripts/recette.sh

etape "4. Correction fictive saisie après la bascule"
CORR="TEST-CORRECTION-$(date -u +%Y%m%dT%H%M%SZ)"
SQL -d tjc -c "UPDATE race_results SET comments='$CORR' WHERE id=(SELECT id FROM race_results ORDER BY id LIMIT 1)" >/dev/null
SQL -d tjc -c "INSERT INTO rating_history (id, horse_id, old_rating, new_rating, change_reason, changed_by)
  SELECT gen_random_uuid(), id, current_rating, current_rating, '$CORR', 'repetition' FROM horses ORDER BY id LIMIT 1" >/dev/null
echo "Correction $CORR : 1 arrivée modifiée, 1 ligne d'historique de rating ajoutée."

etape "5. Retour arrière avec restauration et rapprochement"
debut_retour=$(date +%s)
$C stop app >/dev/null 2>&1
echo "Écritures suspendues : application arrêtée."
SQL -d postgres -q -c "DROP DATABASE IF EXISTS tjc_retour" >/dev/null 2>&1
SQL -d postgres -c "CREATE DATABASE tjc_retour OWNER tjc" >/dev/null
$C --profile sauvegarde run --rm -T --entrypoint pg_restore sauvegarde --no-owner --exit-on-error --dbname=tjc_retour "$D0" 2>/dev/null
echo "D0 restaurée dans tjc_retour."

# Rapprochement : toute ligne (par id) absente ou différente dans la copie
# restaurée est reprise depuis la base courante. Rien n'est écrasé à
# l'aveugle : le détail est affiché table par table.
tables=$(SQL -d tjc -c "SELECT c.table_name FROM information_schema.columns c
  JOIN information_schema.tables t USING (table_schema, table_name)
  WHERE c.table_schema='public' AND c.column_name='id' AND t.table_type='BASE TABLE' AND c.table_name <> '_prisma_migrations'
  ORDER BY 1")
sans_id=$(SQL -d tjc -c "SELECT string_agg(table_name, ' ') FROM information_schema.tables t
  WHERE table_schema='public' AND table_type='BASE TABLE' AND table_name <> '_prisma_migrations'
  AND NOT EXISTS (SELECT 1 FROM information_schema.columns c WHERE c.table_schema='public' AND c.table_name=t.table_name AND c.column_name='id')")
[ -z "$sans_id" ] || { echo "Tables sans colonne id, rapprochement impossible : $sans_id. Retour arrêté." >&2; exit 1; }
repris=0
for t in $tables; do
  SQL -d tjc -c "COPY (SELECT id, md5(x::text) FROM \"$t\" x) TO STDOUT" | LC_ALL=C sort > /tmp/courant.$$
  SQL -d tjc_retour -c "COPY (SELECT id, md5(x::text) FROM \"$t\" x) TO STDOUT" | LC_ALL=C sort > /tmp/restaure.$$
  ids=$(LC_ALL=C comm -23 /tmp/courant.$$ /tmp/restaure.$$ | cut -f1 | sed "s/.*/'&'/" | paste -sd, -)
  cut -f1 /tmp/courant.$$ > /tmp/ids-courant.$$
  cut -f1 /tmp/restaure.$$ > /tmp/ids-restaure.$$
  supprimes=$(LC_ALL=C comm -13 /tmp/ids-courant.$$ /tmp/ids-restaure.$$ | wc -l | tr -d ' ')
  [ "$supprimes" = 0 ] || echo "  $t : $supprimes ligne(s) supprimée(s) depuis D0, à valider à la main (non rejouées)."
  [ -n "$ids" ] || continue
  cols=$(SQL -d tjc -c "SELECT string_agg(quote_ident(column_name), ',' ORDER BY ordinal_position) FROM information_schema.columns WHERE table_schema='public' AND table_name='$t'")
  maj=$(SQL -d tjc -c "SELECT string_agg(quote_ident(column_name)||'=excluded.'||quote_ident(column_name), ',') FROM information_schema.columns WHERE table_schema='public' AND table_name='$t' AND column_name<>'id'")
  n=$(echo "$ids" | tr ',' '\n' | wc -l | tr -d ' ')
  SQL -d tjc -c "COPY (SELECT $cols FROM \"$t\" WHERE id IN ($ids)) TO STDOUT" |
    SQL -d tjc_retour -c "CREATE TEMP TABLE r (LIKE \"$t\"); COPY r FROM STDIN; INSERT INTO \"$t\" ($cols) SELECT $cols FROM r ON CONFLICT (id) DO UPDATE SET $maj" >/dev/null
  echo "  $t : $n ligne(s) reprise(s) depuis la bascule."
  repris=$((repris + n))
done
rm -f /tmp/courant.$$ /tmp/restaure.$$ /tmp/ids-courant.$$ /tmp/ids-restaure.$$
echo "Rapprochement : $repris ligne(s) reprise(s)."

# Contrôle : la copie rapprochée est identique à la base courante.
for t in $tables; do
  a=$(SQL -d tjc -c "SELECT md5(string_agg(md5(x::text), '' ORDER BY id)) FROM \"$t\" x")
  b=$(SQL -d tjc_retour -c "SELECT md5(string_agg(md5(x::text), '' ORDER BY id)) FROM \"$t\" x")
  [ "$a" = "$b" ] || { echo "Écart persistant sur $t : retour arrêté." >&2; exit 1; }
done
echo "Copie rapprochée identique à la base courante sur $(echo "$tables" | wc -w | tr -d ' ') tables."

# Bascule de base : l'ancienne est conservée sous un autre nom, jamais supprimée.
SQL -d postgres -c "ALTER DATABASE tjc RENAME TO tjc_avant_retour_$(date -u +%Y%m%d%H%M%S)" >/dev/null
SQL -d postgres -c "ALTER DATABASE tjc_retour RENAME TO tjc" >/dev/null
TJC_IMAGE=$PRECEDENTE $C up -d --no-deps --force-recreate app >/dev/null 2>&1
attendre_pret "$debut_retour"
echo "Retour arrière effectué en $(( $(date +%s) - debut_retour )) s (écritures suspendues pendant ce temps)."
scripts/recette.sh
present=$(SQL -d tjc -c "SELECT (SELECT count(*) FROM race_results WHERE comments='$CORR') + (SELECT count(*) FROM rating_history WHERE change_reason='$CORR')")
echo "Correction $CORR retrouvée après retour : $present/2."
[ "$present" = 2 ]

echo
echo "Répétition terminée en $(( $(date +%s) - t0 )) s."
