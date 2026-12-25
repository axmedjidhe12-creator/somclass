#!/usr/bin/env bash
# Puts a version of the repository live. Run as the user somclass:
#   /srv/somclass/release.sh            newest commit of main
#   /srv/somclass/release.sh v1.2       a tag or commit
#   /srv/somclass/release.sh --back     the previous version again
#
# /srv/somclass/
#   repo/        clone of the repository
#   shared/      backend.env, frontend.env and files/ (photos, backups)
#   releases/    the last five versions, each complete
#   current ->   the one that is live
set -euo pipefail

BASE="${SOMCLASS_BASE:-/srv/somclass}"
HEALTH="${SOMCLASS_HEALTH:-http://127.0.0.1:4100/api/health}"
KEEP=5

restart() { sudo systemctl restart somclass; }

# The answer must come from the version just started, not from the old one.
healthy() {
  for _ in $(seq 30); do
    if curl -fsS --max-time 4 "$HEALTH" 2>/dev/null | grep -q "\"release\":\"$1\""; then return 0; fi
    sleep 1
  done
  return 1
}

switch_to() {
  ln -sfn "$1" "$BASE/current.new"
  mv -T "$BASE/current.new" "$BASE/current"
  restart
  healthy "$(cat "$1/RELEASE")"
}

previous=""
if [ -L "$BASE/current" ]; then previous="$(readlink -f "$BASE/current")"; fi

if [ "${1:-}" = "--back" ]; then
  target="$(ls -1d "$BASE"/releases/*/ | sed 's#/$##' | grep -vFx "$previous" | awk -v now="$previous" '$0 < now' | tail -1)"
  [ -n "$target" ] || { echo "There is no earlier version." >&2; exit 1; }
  echo "Going back to $(cat "$target/RELEASE")"
  echo "The database keeps its newest tables. If the old version refuses to start, see docs/deployment.md, Rollback."
  switch_to "$target" || { echo "NOT HEALTHY: journalctl -u somclass -n 50" >&2; exit 1; }
  echo "Live: $(cat "$target/RELEASE")"
  exit 0
fi

git -C "$BASE/repo" fetch --quiet --tags --prune origin
wanted="${1:-origin/main}"
commit="$(git -C "$BASE/repo" rev-parse --verify --quiet "origin/$wanted^{commit}" || git -C "$BASE/repo" rev-parse --verify "$wanted^{commit}")"
release="$(date +%Y%m%d-%H%M%S)-${commit:0:7}"
target="$BASE/releases/$release"

echo "== $release: files"
mkdir -p "$target"
git -C "$BASE/repo" archive "$commit" | tar -x -C "$target"
echo "$release" > "$target/RELEASE"
cp "$BASE/shared/frontend.env" "$target/frontend/.env"
ln -s "$BASE/shared/backend.env" "$target/backend/.env"
rm -rf "$target/backend/files"
ln -s "$BASE/shared/files" "$target/backend/files"
# Nothing is live yet: what is half made may go
trap 'rm -rf "$target"' ERR

echo "== web app"
(cd "$target/frontend" && npm ci --no-audit --no-fund && npm run build && rm -rf node_modules)
echo "== API"
(cd "$target/backend" && npm ci --omit=dev --no-audit --no-fund)

echo "== backup, then the database"
cd "$target/backend"
export NODE_ENV=production
if [ -n "$previous" ]; then node scripts/backup.js create; fi
npm run -s db:migrate
npm run -s db:seed
cd "$BASE"
trap - ERR

echo "== live"
if ! switch_to "$target"; then
  echo "NOT HEALTHY. Reason: journalctl -u somclass -n 50" >&2
  if [ -n "$previous" ]; then
    echo "Going back to $(cat "$previous/RELEASE")" >&2
    switch_to "$previous" || echo "The old version does not start either: see docs/deployment.md, Rollback." >&2
  fi
  exit 1
fi

echo "== check"
# Sign in to the demo school, its dashboard, a payment of 1 cancelled at once.
# Without SMOKE_PASSWORD in backend.env: /api/health only.
if ! (cd "$BASE/current/backend" && npm run -s smoke); then
  if [ -n "$previous" ]; then
    echo "The check failed. Going back to $(cat "$previous/RELEASE")" >&2
    switch_to "$previous" || echo "The old version does not start either: see docs/deployment.md, Rollback." >&2
  fi
  exit 1
fi

# Keep the newest few, and always the live one
ls -1d "$BASE"/releases/*/ | sed 's#/$##' | grep -vFx "$target" | head -n -$((KEEP - 1)) | xargs -r rm -rf --
echo "Live: $release"
