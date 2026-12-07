#!/bin/sh
# Prepara o ambiente de produção local: gera o .env.prod com segredos novos e o
# certificado TLS do nginx. Não sobrescreve o que já existe.
set -eu
cd "$(dirname "$0")/.."

if [ -f .env.prod ]; then
  echo ".env.prod já existe; mantido."
else
  cat > .env.prod <<ENV
POSTGRES_PASSWORD=$(openssl rand -hex 24)
BETTER_AUTH_SECRET=$(openssl rand -base64 32)
APP_REPLICAS=3
HTTP_PORT=80
HTTPS_PORT=443
# Hosts pelos quais o app é acessado (separados por vírgula; aceita curinga).
# *.trycloudflare.com cobre a URL do túnel (pnpm prod:tunnel).
AUTH_ALLOWED_HOSTS=localhost,localhost:*,*.trycloudflare.com
GEO_USER_AGENT="ServiAqui/0.1 (projeto academico; contato: seu-email@exemplo.com)"
ENV
  chmod 600 .env.prod
  echo ".env.prod criado."
fi

mkdir -p deploy/certs
if [ -f deploy/certs/cert.pem ] && [ -f deploy/certs/key.pem ]; then
  echo "Certificado TLS já existe; mantido."
elif command -v mkcert >/dev/null 2>&1; then
  mkcert -cert-file deploy/certs/cert.pem -key-file deploy/certs/key.pem \
    localhost 127.0.0.1 ::1
  echo "Certificado TLS criado com mkcert (confiável neste computador)."
else
  openssl req -x509 -newkey rsa:2048 -nodes -days 365 \
    -keyout deploy/certs/key.pem -out deploy/certs/cert.pem \
    -subj "/CN=localhost" \
    -addext "subjectAltName=DNS:localhost,IP:127.0.0.1,IP:::1" 2>/dev/null
  echo "Certificado TLS autoassinado criado (o navegador vai pedir confirmação)."
fi
chmod 600 deploy/certs/key.pem
