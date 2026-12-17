#!/usr/bin/env bash
# systemd ExecStart wrapper for the box. Runs the server from the live git
# checkout via tsx's loader. A wrapper rather than an inline ExecStart so
# `node` resolves through a normal PATH.
#
# ⚠ `exec node --import tsx …`, never `pnpm … start` or the `tsx` CLI: the
# unit's main process must BE node, so an armed SIGTERM reaches the server
# exactly once and starts the in-game countdown (live-ops W3's note). The
# loader order matches the dev entry: tsx's hooks first, then preload.js
# registers the call-security hook and imports the server.
set -euo pipefail
cd "${SAXONBERG_ROOT:-/srv/saxonberg}/packages/server"
exec node --import tsx src/preload.js
