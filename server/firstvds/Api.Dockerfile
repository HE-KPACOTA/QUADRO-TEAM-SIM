FROM node:24-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts --no-fund --no-audit
COPY tools/quadro-social-01/backend/package*.json tools/quadro-social-01/backend/
RUN npm ci --prefix tools/quadro-social-01/backend --omit=dev --ignore-scripts --no-fund --no-audit
COPY tools/quadro-social-01/backend/ tools/quadro-social-01/backend/
COPY server/firstvds/api.mjs server/firstvds/proxy.mjs server/firstvds/migrate.mjs server/firstvds/health.mjs server/firstvds/mail-check.mjs server/firstvds/
COPY src/ src/
COPY map-editor/src/ map-editor/src/
USER node
RUN node -e "Promise.all(['./src/workshop/exchange.js','./src/workshop/contract.js','./src/workshop/data.js','./map-editor/src/model.js','./map-editor/src/race/course.js','./src/fleet/specs.js'].map(x=>import(x)))"
RUN node -e "import('./server/firstvds/api.mjs').then(()=>import('./server/firstvds/migrate.mjs'))"
EXPOSE 3001
CMD ["node", "server/firstvds/api.mjs"]
