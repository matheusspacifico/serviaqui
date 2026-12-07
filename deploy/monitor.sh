#!/bin/sh
# Monitoramento simples do ambiente de produção local: a cada intervalo consulta
# /api/health pelo nginx e conta as réplicas saudáveis. Grava em
# deploy/logs/monitor.log e destaca as falhas.
#
#   sh deploy/monitor.sh           # a cada 5 s, até Ctrl+C
#   sh deploy/monitor.sh 2         # a cada 2 s
#   sh deploy/monitor.sh --once    # uma leitura; sai com 1 se houver falha
set -u
cd "$(dirname "$0")/.."

ONCE=0
INTERVAL=5
case "${1:-}" in
  --once) ONCE=1 ;;
  "") ;;
  *) INTERVAL=$1 ;;
esac

set -a
. ./.env.prod
set +a
URL="https://localhost:${HTTPS_PORT:-443}/api/health"
COMPOSE="docker compose -f compose.prod.yml --env-file .env.prod"
mkdir -p deploy/logs
LOG=deploy/logs/monitor.log

check() {
  now=$(date '+%Y-%m-%d %H:%M:%S')
  out=$(curl -sk --max-time 10 -o /dev/null \
    -w '%{http_code} %{time_total}' "$URL" 2>/dev/null) || out="000 0"
  code=${out% *}
  ms=$(awk "BEGIN { printf \"%d\", ${out#* } * 1000 }")
  states=$($COMPOSE ps app --format '{{.Health}}' 2>/dev/null)
  total=$(printf '%s\n' "$states" | grep -c . || true)
  healthy=$(printf '%s\n' "$states" | grep -c '^healthy$' || true)
  db=$($COMPOSE ps db --format '{{.Health}}' 2>/dev/null)
  nginx=$($COMPOSE ps nginx --format '{{.Health}}' 2>/dev/null)

  level=OK
  [ "$healthy" -lt "$total" ] && level=AVISO
  if [ "$code" != 200 ] || [ "$healthy" -eq 0 ]; then level=FALHA; fi

  line="$now $level http=$code ${ms}ms replicas=$healthy/$total db=${db:-parado} nginx=${nginx:-parado}"
  echo "$line" | tee -a "$LOG"
  [ "$level" != FALHA ]
}

if [ "$ONCE" -eq 1 ]; then
  check
  exit $?
fi

echo "Monitorando $URL a cada ${INTERVAL}s (Ctrl+C para sair). Log em $LOG."
while :; do
  check || true
  sleep "$INTERVAL"
done
