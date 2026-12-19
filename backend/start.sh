#!/bin/sh
# Démarre l'application. Les migrations ne sont plus appliquées ici :
# elles se lancent à part, après une sauvegarde (voir docs/RECONSTRUCTION.md).
set -e
cd backend
exec npm run start
