#!/bin/sh
# Abre o túnel público (Cloudflare quick tunnel) e libera só o host dele em
# AUTH_ALLOWED_HOSTS. A URL muda a cada vez que o túnel sobe: rodar de novo.
set -eu
cd "$(dirname "$0")/.."
COMPOSE="docker compose -f compose.prod.yml --env-file .env.prod --profile tunnel"

$COMPOSE up -d --force-recreate tunnel

url=""
for _ in $(seq 1 30); do
  url=$($COMPOSE logs tunnel 2>/dev/null |
    grep -o 'https://[a-z0-9-]*\.trycloudflare\.com' | tail -1 || true)
  [ -n "$url" ] && break
  sleep 2
done
if [ -z "$url" ]; then
  echo "O túnel não informou a URL. Veja: $COMPOSE logs tunnel" >&2
  exit 1
fi

hosts="localhost,localhost:*,${url#https://}"
if grep -q '^AUTH_ALLOWED_HOSTS=' .env.prod; then
  sed -i "s|^AUTH_ALLOWED_HOSTS=.*|AUTH_ALLOWED_HOSTS=$hosts|" .env.prod
else
  echo "AUTH_ALLOWED_HOSTS=$hosts" >> .env.prod
fi
$COMPOSE up -d app

echo
echo "Endereço público: $url"
