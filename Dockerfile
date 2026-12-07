# SPDX-License-Identifier: AGPL-3.0-only
# The `app` image of Dextérité: the Fastify API, which also serves the built webapp under `/`.
#   docker build --build-arg VERSION=0.1.0 -t alitschgy/dexterite:0.1.0 .
# Multi-platform builds compile once on the build machine; only the production dependencies
# (native modules such as Argon2) are installed for the target platform.
ARG PNPM_VERSION=12.26.0

FROM --platform=$BUILDPLATFORM node:26-alpine AS build
ARG PNPM_VERSION
RUN npm install --global "pnpm@${PNPM_VERSION}"
WORKDIR /src
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml .npmrc ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
COPY packages/domain/package.json packages/domain/
RUN pnpm install --frozen-lockfile
COPY tsconfig.base.json ./
COPY packages/domain packages/domain
COPY apps/api apps/api
COPY apps/web apps/web
RUN pnpm --filter @dexterite/domain build \
    && pnpm --filter @dexterite/api build \
    && pnpm --filter @dexterite/web build

FROM node:26-alpine AS deps
ARG PNPM_VERSION
RUN npm install --global "pnpm@${PNPM_VERSION}"
WORKDIR /src
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml .npmrc ./
COPY apps/api/package.json apps/api/
COPY packages/domain/package.json packages/domain/
RUN pnpm install --frozen-lockfile --prod --filter "@dexterite/api..."

FROM node:26-alpine
ARG VERSION=""
LABEL org.opencontainers.image.title="Dextérité" \
      org.opencontainers.image.description="Collect the animals you observe in the wild: API and webapp" \
      org.opencontainers.image.source="https://github.com/aLitschgy/dexterite-server" \
      org.opencontainers.image.licenses="AGPL-3.0-only" \
      org.opencontainers.image.version="${VERSION}"
ENV NODE_ENV=production \
    PORT=3000 \
    DEXTERITE_WEB_DIR=/app/web \
    DEXTERITE_VERSION=${VERSION}
WORKDIR /app
COPY --from=deps /src/node_modules node_modules
COPY --from=deps /src/apps/api/node_modules apps/api/node_modules
COPY --from=deps /src/packages/domain/node_modules packages/domain/node_modules
COPY package.json LICENSE ./
COPY apps/api/package.json apps/api/
COPY packages/domain/package.json packages/domain/
COPY --from=build /src/packages/domain/dist packages/domain/dist
COPY --from=build /src/apps/api/dist apps/api/dist
COPY --from=build /src/apps/web/dist web
# Short commands for `docker compose exec app …`.
RUN printf '#!/bin/sh\nexec node /app/apps/api/dist/cli/import-reference.js "$@"\n' \
        > /usr/local/bin/import-reference \
    && printf '#!/bin/sh\nexec node /app/apps/api/dist/cli/migrate.js "$@"\n' \
        > /usr/local/bin/migrate \
    && chmod +x /usr/local/bin/import-reference /usr/local/bin/migrate
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 \
    CMD wget --quiet --spider "http://127.0.0.1:${PORT}/api/health" || exit 1
CMD ["node", "apps/api/dist/server.js"]
