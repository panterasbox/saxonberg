# syntax=docker/dockerfile:1
#
# Saxonberg server image — the self-hoster's way to run a private copy of
# the game (live-ops ruling 5). CI builds it on each Friday release tag
# (`2026.51.N`); our own box never runs it — the box follows master from
# its checkout (docs/deployment.md).
#
# The server runs from TypeScript *source* via tsx, not a compiled
# dist: the call-security loader hook stamps every mud/ module at load
# time, and the codebase uses extensionless relative imports that only
# tsx/Vitest resolve (plain Node ESM rejects them). The entry is
# `node --import tsx src/preload.js` — node itself as PID 1's child, so a
# `docker stop` SIGTERM reaches the server once (no pnpm or tsx CLI
# parent forwarding it again).
#
# The client is built here and baked in; the server serves it from its
# own origin via CLIENT_DIST. One container serves everything.

# ── the manifests: every workspace package.json, and nothing else ──
# The install below must see EVERY workspace project (the content packs
# included — a capability pack resolves `@saxonberg/server/mud/…` through
# its own node_modules). Copying the manifests through a stage of their
# own keeps the install layer cached on them alone: this stage re-runs on
# any change, but its output — and so the install's cache key — changes
# only when a manifest does.
FROM node:22-slim AS manifests
WORKDIR /src
COPY . .
RUN find . -name node_modules -prune -o -type f \
      ! -name package.json ! -name pnpm-lock.yaml ! -name pnpm-workspace.yaml \
      -print0 | xargs -0 rm -f \
  && find . -depth -type d -empty -delete

FROM node:22-slim

# The e2e workspace package is part of the install graph, but its
# Playwright browsers are never used at runtime — skip the ~400 MB pull.
ENV PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1
ENV PNPM_HOME=/pnpm
ENV PATH="$PNPM_HOME:$PATH"
RUN npm install -g pnpm@10

WORKDIR /app

COPY --from=manifests /src/ ./
RUN pnpm install --frozen-lockfile

# The rest of the sources, then the type package and the client.
# (The server itself is not compiled — it runs from source via tsx.)
COPY . .

# ⭐ The release's stamp (live-ops D3): no checkout ships in the image, so
# the server reads the version from these. CI passes the tagged commit's
# sha and committer date; a hand build without them is the null build and
# every surface omits the version line rather than make one up.
ARG SAXONBERG_BUILD_SHA=""
ARG SAXONBERG_BUILD_AT=""
ENV SAXONBERG_BUILD_SHA=$SAXONBERG_BUILD_SHA
ENV SAXONBERG_BUILD_AT=$SAXONBERG_BUILD_AT

# The client carries the same stamp (`VITE_BUILD_SHA`) and so does the
# bundle's `build.json`, which the server reads for the client build it
# serves — the same build, so no "newer Saxonberg" notice ever fires here.
RUN pnpm --filter @saxonberg/types build \
  && VITE_BUILD_SHA="$SAXONBERG_BUILD_SHA" pnpm --filter @saxonberg/client build \
  && if [ -n "$SAXONBERG_BUILD_SHA" ]; then \
       printf '{"sha":"%s","at":"%s"}\n' "$SAXONBERG_BUILD_SHA" "$SAXONBERG_BUILD_AT" \
         > packages/client/dist/build.json; \
     fi

ENV NODE_ENV=production
ENV PORT=2010
# The server serves the built client bundle from its own origin.
ENV CLIENT_DIST=/app/packages/client/dist
# Runtime state (the maintenance page, a stop request) — mount a volume
# here to keep the measured reboot estimate's page across containers.
ENV SAXONBERG_ROOT=/app

EXPOSE 2010

# Liveness via the dedicated probe route. node:slim ships no curl/wget,
# so use Node's global fetch. A cold boot takes minutes, not seconds.
HEALTHCHECK --interval=30s --timeout=5s --start-period=600s --retries=3 \
  CMD node -e "fetch('http://localhost:2010/healthz').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

WORKDIR /app/packages/server
CMD ["node", "--import", "tsx", "src/preload.js"]
