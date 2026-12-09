# The Moonshine app: Node and the app's own files. scripts/up.mjs (npm run up) builds it and starts it beside a
# Postgres (docker-compose.yml); the secrets come from .env at start, never from the image.
FROM node:24.22.2-bookworm-slim

WORKDIR /app
COPY . .

# The packages: the build context's node_modules when it has them (a machine without the registry), less the
# development ones; else the packages of the lock file.
RUN if [ -f node_modules/pg/package.json ]; then npm prune --omit=dev --offline --no-audit --no-fund; \
    else rm -rf node_modules && npm ci --omit=dev --no-audit --no-fund; fi

# The server serves dist/: the screens of public/, and a root page that opens them at /app/ui/index.html.
RUN rm -rf dist && cp -r public dist \
 && printf '%s\n' '<!doctype html><meta charset="utf-8"><title>Moonshine</title><meta http-equiv="refresh" content="0;url=/app/ui/index.html"><a href="/app/ui/index.html">Open Moonshine</a>' > dist/index.html

ENV NODE_ENV=production
USER node
CMD ["node", "server/server.mjs"]
