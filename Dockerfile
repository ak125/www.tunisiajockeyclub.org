# syntax=docker/dockerfile:1.7
# Image de l'application Tunisia Jockey Club (NestJS + React Router).
# Étape 06 : multiétape, Node 24, dépendances figées par package-lock.json,
# utilisateur non privilégié, aucune migration au démarrage.
#
#   docker build -t tjc-app:<sha> .                     # application
#   docker build --target migration -t tjc-migration:<sha> .  # migrations Prisma
#
# Derrière un proxy d'entreprise (certificat maison), ajouter :
#   --secret id=ca_proxy,src=/chemin/ca.pem   (jamais copié dans l'image)

# Node 24 LTS, image figée par empreinte (mettre à jour volontairement).
ARG NODE_IMAGE=node:24-bookworm-slim@sha256:115c0283a4266dd3efe6c0cd3841738842d8fd66fb8b4fd2eebbaee2ff7d27b8

# ------------------------------------------------------------------ base
FROM ${NODE_IMAGE} AS base
# Prisma a besoin d'OpenSSL (absent de l'image slim).
# SIGTERM est géré par Nest (enableShutdownHooks) ; Compose ajoute `init: true`.
RUN apt-get update \
 && apt-get install -y --no-install-recommends openssl \
 && rm -rf /var/lib/apt/lists/*
ENV TZ=Africa/Tunis \
    NPM_CONFIG_UPDATE_NOTIFIER=false \
    NPM_CONFIG_FUND=false \
    NPM_CONFIG_AUDIT=false
WORKDIR /app

# ------------------------------------------------------------------ manifestes
FROM base AS manifestes
COPY package.json package-lock.json ./
COPY backend/package.json backend/
COPY frontend/package.json frontend/
COPY packages/convex/package.json packages/convex/
COPY packages/eslint-config/package.json packages/eslint-config/
COPY packages/typescript-config/package.json packages/typescript-config/

# ------------------------------------------------------------------ dépendances complètes (build)
FROM manifestes AS deps
RUN --mount=type=cache,target=/root/.npm \
    --mount=type=secret,id=ca_proxy,required=false \
    NODE_EXTRA_CA_CERTS=$([ -f /run/secrets/ca_proxy ] && echo /run/secrets/ca_proxy) \
    npm ci --include=dev

# ------------------------------------------------------------------ build
FROM deps AS build
COPY . .
RUN npx --workspace backend prisma generate \
 && npm run build --workspace backend \
 && npm run build --workspace frontend

# ------------------------------------------------------------------ migration (lancée à part, jamais au démarrage)
FROM build AS migration
USER node
WORKDIR /app/backend
CMD ["npx", "prisma", "migrate", "deploy"]

# ------------------------------------------------------------------ dépendances de production
FROM manifestes AS deps-prod
RUN --mount=type=cache,target=/root/.npm \
    --mount=type=secret,id=ca_proxy,required=false \
    NODE_EXTRA_CA_CERTS=$([ -f /run/secrets/ca_proxy ] && echo /run/secrets/ca_proxy) \
    npm ci --omit=dev \
 # Les dossiers node_modules des workspaces n'existent que si npm y place
 # des versions en conflit : on les crée pour que l'étape suivante les copie
 # dans tous les cas, vides ou non.
 && mkdir -p backend/node_modules frontend/node_modules
# Client Prisma généré au build (le CLI prisma n'est pas en production).
COPY --from=build /app/node_modules/.prisma node_modules/.prisma

# ------------------------------------------------------------------ exécution
FROM base AS app
ENV NODE_ENV=production \
    PORT=3000
# npm peut garder des dépendances dans le dossier du workspace (versions en
# conflit) : on copie donc aussi backend/node_modules et frontend/node_modules.
COPY --from=deps-prod --chown=node:node /app/node_modules node_modules
COPY --from=deps-prod --chown=node:node /app/backend/node_modules backend/node_modules
COPY --from=deps-prod --chown=node:node /app/frontend/node_modules frontend/node_modules
COPY --from=deps-prod --chown=node:node /app/package.json ./
COPY --chown=node:node packages packages
COPY --from=build --chown=node:node /app/backend/package.json backend/
COPY --from=build --chown=node:node /app/backend/dist backend/dist
COPY --from=build --chown=node:node /app/backend/prisma/schema.prisma backend/prisma/schema.prisma
COPY --from=build --chown=node:node /app/frontend/package.json /app/frontend/index.cjs frontend/
COPY --from=build --chown=node:node /app/frontend/build frontend/build
USER node
WORKDIR /app/backend
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=3s --start-period=30s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||3000)+'/api/monitoring/live').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "dist/main"]
