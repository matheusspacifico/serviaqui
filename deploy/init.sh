#!/bin/sh
# Prepara o ambiente de produção local: gera o .env.prod com segredos novos.
# Não sobrescreve o que já existe.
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
# Hosts pelos quais o app é acessado (separados por vírgula). Some aqui o
# domínio do túnel, por exemplo: localhost,localhost:*,meu-app.ngrok-free.app
AUTH_ALLOWED_HOSTS=localhost,localhost:*
GEO_USER_AGENT="ServiAqui/0.1 (projeto academico; contato: seu-email@exemplo.com)"
ENV
  chmod 600 .env.prod
  echo ".env.prod criado."
fi
