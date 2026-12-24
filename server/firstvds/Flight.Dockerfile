# Build context is the project root. Compile in the builder's /tmp, never in
# the running worker's noexec tmpfs. The setup script pins OFS, BF and proto.
FROM node:24-bookworm-slim AS node
FROM rust:1-bookworm AS build
COPY --from=node /usr/local/bin/node /usr/local/bin/node
COPY --from=node /usr/local/lib/node_modules/npm /usr/local/lib/node_modules/npm
RUN test "$(dpkg --print-architecture)" = amd64 \
    && ln -s /usr/local/lib/node_modules/npm/bin/npm-cli.js /usr/local/bin/npm \
    && apt-get update \
    && apt-get install -y --no-install-recommends build-essential ca-certificates git python3 \
    && rm -rf /var/lib/apt/lists/*
ENV QUADRO_BF_HOME=/opt/quadro-bf
WORKDIR /app
COPY package.json package-lock.json ./
COPY tools/betaflight/package*.json tools/betaflight/setup.mjs tools/betaflight/paths.mjs tools/betaflight/drive-*.mjs tools/betaflight/drive-*.rs ./tools/betaflight/
RUN npm ci --omit=dev --ignore-scripts --no-audit --no-fund && npm run bf:setup

FROM node AS worker
ENV NODE_ENV=production QUADRO_BF_HOME=/opt/quadro-bf HOME=/tmp
WORKDIR /app
# setup.mjs makes runtime directories and binaries private (0700).
COPY --from=build --chown=node:node /opt/quadro-bf /opt/quadro-bf
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/tools/betaflight ./tools/betaflight
COPY package.json ./
COPY tools/betaflight/*.mjs ./tools/betaflight/
COPY src ./src
COPY server/firstvds/flight.mjs server/firstvds/proxy.mjs server/firstvds/health.mjs ./server/firstvds/
USER node
RUN node tools/betaflight/setup.mjs --doctor && node -e "import('./server/firstvds/flight.mjs')"
EXPOSE 3010
CMD ["node", "server/firstvds/flight.mjs"]
