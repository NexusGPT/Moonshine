# The Moonshine app: Node and the app's own files. scripts/up.mjs (pnpm run up) builds it and starts it beside a
# Postgres (docker-compose.yml); the secrets come from .env at start, never from the image.
FROM node:24.22.2-bookworm-slim

WORKDIR /app
COPY . .

# The packages: the production packages of pnpm-lock.yaml, installed by the pnpm version package.json names
# ("packageManager"). The build context holds no node_modules (.dockerignore): this machine's may hold files
# built for another system.
RUN corepack enable && pnpm install --prod --frozen-lockfile

# The server serves dist/: the screens of public/, and a root page that opens them at /app/ui/index.html.
RUN rm -rf dist && cp -r public dist \
 && printf '%s\n' '<!doctype html><meta charset="utf-8"><title>Moonshine</title><meta http-equiv="refresh" content="0;url=/app/ui/index.html"><a href="/app/ui/index.html">Open Moonshine</a>' > dist/index.html

ENV NODE_ENV=production
USER node
CMD ["node", "server/server.mjs"]
