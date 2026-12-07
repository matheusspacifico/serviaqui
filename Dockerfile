# syntax=docker/dockerfile:1

FROM node:24-alpine AS base
RUN corepack enable
WORKDIR /app

FROM base AS deps
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN --mount=type=cache,target=/root/.local/share/pnpm/store \
    pnpm install --frozen-lockfile

# Imagem com o código-fonte e as dependências de desenvolvimento: aplica o
# schema, roda os seeds e criptografa o que ainda estiver em texto puro
# (serviço "migrate" do compose).
FROM deps AS tools
COPY . .
CMD ["sh", "-c", "pnpm exec drizzle-kit push --force && pnpm exec tsx src/db/seed.ts && pnpm exec tsx src/db/encrypt.ts"]

FROM deps AS builder
COPY . .
ENV NEXT_TELEMETRY_DISABLED=1
# Valores só para o build; os de verdade chegam em tempo de execução.
RUN DATABASE_URL=postgresql://build:build@localhost:5432/build \
    BETTER_AUTH_SECRET=build-only-secret-build-only-secret \
    pnpm build

FROM node:24-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    HOSTNAME=0.0.0.0 \
    PORT=3000
COPY --from=builder --chown=node:node /app/public ./public
COPY --from=builder --chown=node:node /app/.next/standalone ./
COPY --from=builder --chown=node:node /app/.next/static ./.next/static
USER node
EXPOSE 3000
CMD ["node", "server.js"]
