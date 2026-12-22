#!/bin/sh
# Compare deux exports Convex (ZIP de `npx convex export`), table par table,
# sans rien afficher des données : seulement le nom de chaque table, son
# nombre de documents et si son contenu est identique.
#
#   scripts/comparer-exports.sh avant.zip apres.zip
#
# Sert à prouver une restauration : exporter, restaurer ailleurs, réexporter,
# comparer. Code de sortie 1 au moindre écart.
set -eu
A=${1:?export de référence manquant}
B=${2:?export à comparer manquant}
tables() { unzip -Z1 "$1" | grep '/documents\.jsonl$' | LC_ALL=C sort; }
empreinte() { unzip -p "$1" "$2" | LC_ALL=C sort | sha256sum | cut -d' ' -f1; }
lignes() { unzip -p "$1" "$2" | grep -c . || true; }

ta=$(tables "$A"); tb=$(tables "$B")
ecarts=0
echo "| Table | Documents | Identique |"
echo "|---|---|---|"
for f in $ta; do
  t=${f%/documents.jsonl}
  if ! printf '%s\n' "$tb" | grep -qx "$f"; then
    echo "| $t | $(lignes "$A" "$f") | absente de la restauration |"; ecarts=$((ecarts + 1)); continue
  fi
  if [ "$(empreinte "$A" "$f")" = "$(empreinte "$B" "$f")" ]; then
    echo "| $t | $(lignes "$A" "$f") | oui |"
  else
    echo "| $t | $(lignes "$A" "$f") → $(lignes "$B" "$f") | **non** |"; ecarts=$((ecarts + 1))
  fi
done
for f in $tb; do
  printf '%s\n' "$ta" | grep -qx "$f" || { echo "| ${f%/documents.jsonl} | $(lignes "$B" "$f") | en trop dans la restauration |"; ecarts=$((ecarts + 1)); }
done
echo
if [ "$ecarts" -eq 0 ]; then echo "Exports identiques sur $(printf '%s\n' "$ta" | grep -c .) table(s)."; else echo "$ecarts écart(s)."; fi
[ "$ecarts" -eq 0 ]
