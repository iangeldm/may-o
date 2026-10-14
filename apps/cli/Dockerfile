# syntax=docker/dockerfile:1.7
#
# `mayo serve` (y `mayo gateway`) en un contenedor. El contexto es la raíz del
# monorepo (el motor vive en packages/agent):
#
#   docker build -f apps/cli/Dockerfile -t mayo .
#
# apps/cli/docker-compose.yml ya lo pasa. Los datos viven en /data (un volumen).

ARG NODE_IMAGE=node:22-bookworm-slim
ARG PNPM_VERSION=11.17.0

# --- Compilar -------------------------------------------------------------------
FROM ${NODE_IMAGE} AS build
ARG PNPM_VERSION
RUN npm install -g pnpm@${PNPM_VERSION}

WORKDIR /repo
# Los manifiestos de todo el workspace (el lockfile es uno solo). `pnpm deploy`
# instala solo lo del CLI (con el motor y la configuración), no las demás apps.
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/web/package.json apps/web/
COPY apps/desktop/package.json apps/desktop/
COPY apps/mobile/package.json apps/mobile/
COPY apps/server/package.json apps/server/
COPY apps/cli/package.json apps/cli/
COPY packages/agent/package.json packages/agent/
COPY packages/agent/src packages/agent/src
COPY packages/config packages/config

# Con herramientas de desarrollo (esbuild) para compilar dist/mayo.js.
RUN pnpm --filter @may-o/cli deploy --legacy /build
COPY apps/cli/tsconfig.json /build/
COPY apps/cli/scripts /build/scripts
COPY apps/cli/src /build/src
RUN cd /build && node scripts/build.mjs

# Solo lo que corre: sin herramientas de desarrollo. El motor ya va dentro de
# dist/mayo.js.
RUN pnpm --filter @may-o/cli deploy --legacy --prod /app \
  && rm -rf /app/node_modules/@may-o \
  && cp -r /build/dist /app/dist

# --- Correr ---------------------------------------------------------------------
FROM ${NODE_IMAGE}

# git y bash para la terminal de la dueña; ps para los procesos; tini reparte
# las señales (Ctrl+C, docker stop) y recoge los procesos huérfanos.
RUN apt-get update \
  && apt-get install -y --no-install-recommends bash ca-certificates git procps tini \
  && rm -rf /var/lib/apt/lists/*

WORKDIR /app
COPY --from=build /app/package.json ./package.json
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
RUN chmod +x dist/mayo.js && ln -s /app/dist/mayo.js /usr/local/bin/mayo \
  && mkdir -p /data/home && chown -R node:node /data

# Todo lo de May-O en /data: personas, conversaciones, claves cifradas, la
# Papelera y la configuración de git (HOME). Sin llavero del sistema: las
# claves de cada persona van cifradas en el volumen (MAYO_SERVER_KEY).
ENV NODE_ENV=production \
  MAYO_HOME=/data \
  HOME=/data/home \
  SHELL=/bin/bash \
  MAYO_NO_KEYRING=1 \
  NODE_OPTIONS=--disable-warning=ExperimentalWarning

USER node
WORKDIR /data
VOLUME ["/data"]
EXPOSE 4747

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:4747/v1/health').then((r) => process.exit(r.ok ? 0 : 1), () => process.exit(1))"]

ENTRYPOINT ["tini", "--", "node", "/app/dist/mayo.js"]
CMD ["serve", "--host", "0.0.0.0"]
