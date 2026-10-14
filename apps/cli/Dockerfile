# syntax=docker/dockerfile:1.7
#
# `mayo serve` (y `mayo gateway`) en un contenedor. El motor llega como un
# contexto aparte llamado `agent`:
#
#   docker build --build-context agent=../may-o-agent -t mayo .
#   docker build --build-context agent=https://github.com/iangelmanuel/may-o-agent.git#main -t mayo .
#
# docker-compose.yml ya lo pasa. Los datos viven en /data (un volumen).

ARG NODE_IMAGE=node:22-bookworm-slim
ARG PNPM_VERSION=11.17.0

# --- Compilar -------------------------------------------------------------------
FROM ${NODE_IMAGE} AS build
ARG PNPM_VERSION
RUN npm install -g pnpm@${PNPM_VERSION}

# Lado a lado, como en tu equipo: package.json pide file:../may-o-agent.
COPY --from=agent package.json /build/may-o-agent/package.json
COPY --from=agent src /build/may-o-agent/src

WORKDIR /build/may-o-cli
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile
COPY tsconfig.json ./
COPY scripts ./scripts
COPY src ./src
RUN pnpm build

# Solo lo que corre: sin las herramientas de desarrollo.
RUN rm -rf node_modules && pnpm install --frozen-lockfile --prod

# --- Correr ---------------------------------------------------------------------
FROM ${NODE_IMAGE}

# git y bash para la terminal de la dueña; ps para los procesos; tini reparte
# las señales (Ctrl+C, docker stop) y recoge los procesos huérfanos.
RUN apt-get update \
  && apt-get install -y --no-install-recommends bash ca-certificates git procps tini \
  && rm -rf /var/lib/apt/lists/*

WORKDIR /app
COPY --from=build /build/may-o-cli/package.json ./package.json
COPY --from=build /build/may-o-cli/node_modules ./node_modules
COPY --from=build /build/may-o-cli/dist ./dist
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
