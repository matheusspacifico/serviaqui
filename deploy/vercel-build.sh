#!/bin/sh
# Build na Vercel (vercel.json). Em produção faz antes o papel do serviço
# "migrate" do compose: aplica o schema, roda o seed e cifra o que estiver em
# texto puro, pela conexão direta do Neon (sem o pooler). Previews só constroem.
set -eu
cd "$(dirname "$0")/.."

if [ "${VERCEL_ENV:-}" = "production" ]; then
  export DATABASE_URL="${DATABASE_URL_UNPOOLED:-$DATABASE_URL}"
  pnpm exec drizzle-kit push --force
  pnpm exec tsx src/db/seed.ts
  pnpm exec tsx src/db/encrypt.ts
fi

pnpm exec next build
