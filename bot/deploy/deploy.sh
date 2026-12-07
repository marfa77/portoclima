#!/usr/bin/env bash
# Deploy the Telegram bot from this laptop to the VPS (same host and conventions as Emigro).
# Touches only /opt/portoclima and portoclima-bot.service — nothing under /opt/emigro, system Node stays as is.
# .env and data/ on the server are never overwritten.
set -euo pipefail
BOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"

DEPLOY_USER_HOME="$(python3 -c 'import os,pwd; print(pwd.getpwuid(os.getuid()).pw_dir)' 2>/dev/null || echo "/Users/$(whoami)")"
SERVER_USER="${SERVER_USER:-root}"
SERVER_HOST="${SERVER_HOST:-37.27.0.210}"
SSH_KEY="${SSH_KEY:-${DEPLOY_USER_HOME}/.ssh/id_ed25519_github}"
REMOTE="${REMOTE:-/opt/portoclima}"
NODE_VERSION="${NODE_VERSION:-v22.23.5}"
SSH=(ssh -i "${SSH_KEY}" -o StrictHostKeyChecking=no)

echo "🤖 Deploy Porto Clima bot → ${SERVER_USER}@${SERVER_HOST}:${REMOTE}/bot (node ${NODE_VERSION})"

"${SSH[@]}" "${SERVER_USER}@${SERVER_HOST}" "mkdir -p ${REMOTE}/bot/data"

rsync -avz --delete -e "ssh -i ${SSH_KEY} -o StrictHostKeyChecking=no" \
  --exclude 'node_modules' --exclude '.env' --exclude 'data/' --exclude 'test/' \
  "${BOT_DIR}/" \
  "${SERVER_USER}@${SERVER_HOST}:${REMOTE}/bot/"

"${SSH[@]}" "${SERVER_USER}@${SERVER_HOST}" bash -s <<REMOTE
set -euo pipefail
cd "${REMOTE}"

# Own Node for the bot (node:sqlite needs >= 22.13); system Node used by Emigro is not touched.
if [[ "\$(${REMOTE}/node/bin/node -v 2>/dev/null || true)" != "${NODE_VERSION}" ]]; then
  ARCH="\$(uname -m)"; case "\$ARCH" in x86_64) ARCH=x64 ;; aarch64) ARCH=arm64 ;; esac
  echo "Installing Node ${NODE_VERSION} (\$ARCH) into ${REMOTE}/node…"
  TMP="\$(mktemp -d)"; trap 'rm -rf "\$TMP"' EXIT
  curl -fsSL "https://nodejs.org/dist/${NODE_VERSION}/node-${NODE_VERSION}-linux-\$ARCH.tar.xz" -o "\$TMP/node.tar.xz"
  rm -rf node && mkdir node && tar -xJf "\$TMP/node.tar.xz" -C node --strip-components=1
fi
export PATH="${REMOTE}/node/bin:\$PATH"

cd bot
npm ci --omit=dev --no-audit --no-fund
chown -R www-data:www-data data
if [[ -f .env ]]; then chown www-data:www-data .env && chmod 600 .env; fi

cp deploy/portoclima-bot.service /etc/systemd/system/
systemctl daemon-reload
systemctl enable portoclima-bot >/dev/null

if [[ ! -f .env ]]; then
  echo "⚠️  ${REMOTE}/bot/.env is missing — create it from .env.example (TELEGRAM_BOT_TOKEN, ANTHROPIC_API_KEY), then:"
  echo "    systemctl restart portoclima-bot"
  exit 0
fi

systemctl restart portoclima-bot
sleep 4
systemctl --no-pager --lines=15 status portoclima-bot || true
echo "✅ portoclima-bot running — logs: journalctl -u portoclima-bot -f"
REMOTE
