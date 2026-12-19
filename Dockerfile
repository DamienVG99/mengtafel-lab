# Mengtafel Lab: Node-versie met SQLite en audio op een volume
ARG NODE_IMAGE=node:24-alpine
FROM ${NODE_IMAGE}

ENV NODE_ENV=production \
    PORT=8080 \
    DATA_DIR=/data \
    IMPORT_DIR=/app/multitracks

WORKDIR /app
# Geen npm-pakketten nodig: de server gebruikt alleen ingebouwde Node-modules.
COPY package.json ./
COPY src ./src
COPY server ./server
COPY public ./public
COPY migrations ./migrations
COPY multitracks ./multitracks

RUN mkdir -p /data && chown node:node /data
USER node
VOLUME ["/data"]
EXPOSE 8080

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s \
  CMD wget -qO- http://127.0.0.1:8080/healthz || exit 1

CMD ["node", "--disable-warning=ExperimentalWarning", "server/index.js"]
