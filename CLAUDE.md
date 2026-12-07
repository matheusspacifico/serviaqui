# ServiAqui

Marketplace de prestadores de serviço (projeto de faculdade).
Estado atual: stack, autenticação, design system, perfil do prestador (cadastro/edição em `/dashboard/prestador`, página pública em `/prestador/[id]`), busca geolocalizada em `/buscar` (por distância ou por bairro), contato por WhatsApp ou telefone com registro do evento, avaliação (nota 1–5 e comentário) com reputação no perfil e na busca, ambiente de produção local (`compose.prod.yml`: réplicas atrás do nginx com TLS, healthcheck, criptografia de campo e retenção de 90 dias) e configuração de deploy em nuvem (Vercel + Neon; `vercel.json`).

## Stack

- Next.js 16 (App Router) + TypeScript, pasta `src/`, alias `@/*`
- Tailwind CSS 4 + shadcn/ui (estilo `base-nova`, componentes em cima do Base UI)
- Better Auth 1.7 com e-mail/senha e adapter Drizzle (`@better-auth/drizzle-adapter`)
- Drizzle ORM + drizzle-kit, driver `postgres` (postgres-js)
- PostgreSQL 16 em Docker (`docker-compose.yml`)
- pnpm

## Estrutura

```
src/
  app/                      rotas (App Router)
    api/auth/[...all]/      route handler do Better Auth
    api/health/             healthcheck (consulta o banco; 503 se não responder)
    api/cron/retention/     retenção diária na nuvem (cron da Vercel; exige CRON_SECRET)
    sign-up, sign-in, forgot-password   page.tsx (server) + *-form.tsx (client)
    reset-password
    dashboard/              rota protegida (requireSession)
      prestador/            criar/editar perfil: page.tsx, provider-profile-form.tsx, actions.ts
    prestador/[id]/         página pública do perfil (sem sessão; nunca consulta o telefone); actions.ts tem contato e submitReview
    buscar/                 busca pública: page.tsx (server), search-form.tsx (client), actions.ts
  app/design/               vitrine do design system
  components/               componentes de domínio
  components/ui/            componentes shadcn/ui
  db/
    index.ts                client Drizzle
    schema.ts               schema do banco (único lugar)
    seed.ts                 seed das categorias de serviço e das cidades pré-carregadas (pnpm db:seed)
    seed-demo.ts            prestadores fictícios em São Paulo e Campinas (pnpm db:seed:demo)
    places.ts               liga áreas antigas a geo_place e carrega cidades (pnpm db:places)
    encrypt.ts              cifra telefones e IPs ainda em texto puro (pnpm db:encrypt)
    retention.ts            anonimização de 90 dias das sessões (pnpm db:retention)
  data/
    municipalities.json     municípios do Brasil (gerado por scripts/build-municipalities.ts; commitado)
    preloaded-cities.json   bairros de cidades gravados pelo seed, sem consultar o mapa (hoje São Carlos/SP)
  lib/
    auth.ts                 config do Better Auth (server)
    auth-client.ts          client do Better Auth (browser)
    auth-validation.ts      validadores e limites de senha (cliente e servidor)
    auth-errors.ts          tradução dos erros do Better Auth por código
    session.ts              getSession, requireSession, redirectIfAuthenticated
    redirect.ts             safeRedirectPath (redirectTo seguro)
    provider-validation.ts  campos, limites e validadores do perfil (cliente e servidor)
    provider-queries.ts     leitura de categorias e perfis (só servidor)
    geo.ts                  Haversine, bounding box, formatDistance (puro)
    search-validation.ts    limites, tipos e parser da busca (puro)
    municipalities.ts       consultas à lista de municípios (só servidor)
    overpass.ts             cliente do Overpass, com fila e 1 consulta/s (só servidor)
    geo-places.ts           ensurePlaces, ensureCityNeighborhoods (só servidor)
    provider-search.ts      queries da busca e da lista de bairros (só servidor)
    ranking.ts              nota ajustada (média bayesiana) e critério de ordenação (puro)
    reputation.ts           validação da avaliação, cálculo de média/contagem e formatação (puro)
    geo-actions.ts          actions públicas: listStateCities, listCityNeighborhoods, detectCity
    browser-location.ts     navigator.geolocation e Permissions API (só browser)
    crypto.ts               AES-256-GCM de campo: encryptField, decryptField (só servidor)
    retention.ts            prazo de retenção de localização (puro)
    retention-job.ts        runRetention: a anonimização em si (só servidor)
  proxy.ts                  checagem otimista de cookie nas rotas logadas
    utils.ts                helper cn()
drizzle.config.ts
docker-compose.yml          Postgres de desenvolvimento
compose.prod.yml            produção local: db, migrate, app ×N, nginx, retention, tunnel, k6
Dockerfile                  alvos `runner` (app standalone) e `tools` (schema, seeds, scripts)
deploy/                     nginx (config e template), init.sh, tunnel.sh, monitor.sh, vercel-build.sh
vercel.json                 deploy em nuvem: build, região (iad1, ao lado do banco) e cron da retenção
tests/load/                 teste de carga k6
tests/perf/                 medição da criação de perfil (Playwright)
```

## Design system

- Visual quente: primária terracota, neutros quentes, só tema light (sem `.dark`).
- Tokens em `src/app/globals.css`. Usar sempre os semânticos (`primary`, `muted-foreground`, `destructive`, `success`, `warning`, `rating`), nunca cores cruas tipo `text-red-600`.
- Fontes: Geist no corpo (`font-sans`), Bricolage Grotesque nos títulos (`font-heading`, aplicado automático em h1–h3).
- Componentes de domínio em `src/components/` (`logo`, `rating-stars`, `site-header`, `auth-shell`, `sign-out-button`, `form-field`, `choice-chips`, `tag-input`, `provider-card`, `searchable-list`, `searchable-select`, `provider-contact`, `provider-reviews`, `review-dialog`); shadcn fica em `src/components/ui/`.
- Formulários: `FormField` para um `Input` com rótulo/dica/erro; `Field` (mesmo arquivo) para qualquer outro controle (textarea, select) e, com `as="fieldset"`, para grupos. `ChoiceChips` é a seleção múltipla em etiquetas; `TagInput` é a lista de etiquetas digitadas. `SearchableList` é um campo de filtro com lista de seleção única (cidades, bairros); `SearchableSelect` é a mesma lista aberta por um botão no estilo do `Select`. `TagInput` aceita `suggestions` (autocompletar) e mostra "Remover todos" a partir de 5 itens. `ProviderCard` é o card de resultado da busca. `ReputationSummary` (em `provider-reviews`) mostra estrelas, média e contagem, ou "Novo no ServiAqui"; `ProviderReviews` é a seção de avaliações do perfil; `ReviewDialog` é o dialog de avaliar/editar.
- Vitrine em `/design`: todo componente novo reutilizável entra lá.
- Toasts com `sonner` (`toast.success(...)`); o `Toaster` já está no layout.

## Testes

- Unitários só para módulos puros, com `node:test` (`pnpm test`). Arquivo novo de teste entra no script `test` do `package.json`.
- Roteiros manuais em `docs/testes/` (`autenticacao.md`, `perfil-prestador.md`, `busca.md`, `avaliacao.md`, `nao-funcionais.md`), com registro de execução no fim.
- Carga: `pnpm prod:loadtest` (k6 em container, contra o nginx do compose de produção). Tempo de criação de perfil: `pnpm perf:profile` (usa o Playwright do `@playwright/cli` global).

## Roadmap

Tasks em `docs/roadmap.md`, ligadas às atividades (ATxx) do cronograma. Marcar `[x]` ao concluir.

## Comandos

```bash
pnpm dev          # servidor de desenvolvimento
pnpm build        # build de produção
pnpm lint         # ESLint
pnpm typecheck    # tsc --noEmit
pnpm test         # testes unitários (node:test via tsx) dos módulos puros de src/lib
pnpm db:up        # sobe o Postgres (docker compose up -d)
pnpm db:down      # derruba o Postgres
pnpm db:push      # aplica o schema no banco
pnpm db:seed      # grava as categorias e os bairros das cidades pré-carregadas (idempotente; rodar depois do db:push)
pnpm db:seed:demo # prestadores de demonstração com coordenadas fixas (--clean remove)
pnpm db:places    # liga áreas sem place_id a geo_place e carrega as cidades dos perfis (--reload recarrega)
pnpm data:municipalities  # regenera src/data/municipalities.json
pnpm data:city SP "São Carlos"  # copia os bairros de uma cidade já carregada no banco para src/data/preloaded-cities.json
pnpm db:encrypt   # cifra o que ainda está em texto puro (idempotente)
pnpm db:retention # anonimização de 90 dias (--dry-run só conta)
pnpm prod:init    # gera .env.prod e o certificado TLS (não sobrescreve)
pnpm prod:up      # sobe a produção local (prod:down, prod:ps, prod:logs)
pnpm prod:tunnel  # túnel público; grava o host em AUTH_ALLOWED_HOSTS
pnpm prod:monitor # consulta /api/health e as réplicas a cada 5 s
pnpm prod:loadtest # k6 (prod:loadtest:smoke para a versão curta)
pnpm prod:seed:demo / prod:retention  # seed de demonstração e retenção no banco de produção local
pnpm cloud:env    # baixa as variáveis de produção da Vercel para .env.cloud
pnpm cloud:seed:demo / cloud:retention  # o mesmo, no banco da nuvem (usa .env.cloud)
pnpm db:studio    # Drizzle Studio
pnpm db:generate  # gera migrations SQL (não usado por enquanto)
```

## Convenções

- Schema do banco só em `src/db/schema.ts`. As tabelas do Better Auth são geradas com `pnpm dlx auth@latest generate --config src/lib/auth.ts --output src/db/schema.ts`; tabelas da aplicação entram no mesmo arquivo, escritas à mão.
- Usar `pnpm db:push` pra sincronizar o banco e, em seguida, `pnpm db:seed`. Sem migrations por enquanto.
- Componentes de UI vêm do shadcn (`pnpm dlx shadcn@latest add <componente>`). O Button do estilo `base-nova` usa a prop `render` (não existe `asChild`); ao renderizar um `Link`, passar também `nativeButton={false}`.
- Mutações via server actions. Autenticação no browser usa o `authClient`; no servidor, a sessão é lida só por `src/lib/session.ts` (`getSession`, `requireSession`, `redirectIfAuthenticated`), nunca por `auth.api.getSession` direto.
- Toda rota logada nova entra no `matcher` de `src/proxy.ts` **e** chama `requireSession()` na página ou na server action. O proxy só confere se o cookie existe; sozinho não é proteção.
- Telas só para deslogado (`/sign-in`, `/sign-up`, `/forgot-password`) chamam `redirectIfAuthenticated()` na página, não no proxy.
- Prestador é qualquer conta com uma linha em `provider_profile` (1:1 com `user`); não há coluna de papel. O dono do perfil é sempre o usuário da sessão, nunca um id vindo do cliente.
- Regras e mensagens do perfil ficam só em `src/lib/provider-validation.ts`; o formulário e a server action chamam o mesmo `parseProviderProfile`.
- O telefone do prestador não aparece em página pública: `getPublicProviderProfile` não seleciona `phone`. O contato entra na Fase 4, por botões que registram o evento.
- Lugares: `geo_place` tem uma linha por (UF, cidade, bairro); `geo_city` marca as cidades cujos bairros já vieram do mapa. Toda `provider_area` nova é gravada com `place_id`, via `ensurePlaces`. Bairro fora do mapa fica com a coordenada da sede do município (`origin = "provider"`).
- No cadastro do prestador a cidade é escolhida da lista (`listStateCities`) e os bairros têm autocompletar (`listCityNeighborhoods`); "Sugerir bairros" (`suggestNeighborhoods`) preenche a lista a partir de um bairro de referência e um raio, que não são gravados. Limite de 30 bairros.
- A cidade do prestador precisa existir em `src/data/municipalities.json` (`findMunicipality`); grava-se o nome oficial. Esse JSON só é importado por código de servidor.
- O Overpass só é chamado por `ensureCityNeighborhoods` (uma vez por cidade) e só recebe o código IBGE. Na action de salvar perfil ele roda em `after()`, sem atrasar a resposta.
- A busca é pública e lida por server actions (`searchProviders` em `src/app/buscar/actions.ts`, mais as de `src/lib/geo-actions.ts`): exceção consciente a "mutações via server actions", porque as coordenadas do cliente não podem ir na URL. Elas não chamam `requireSession`, não logam a entrada e não selecionam `phone`.
- As coordenadas do cliente nunca são gravadas, logadas, postas na URL nem enviadas a serviço externo. Por isso `next.config.ts` desliga `logging.serverFunctions` (o `next dev` logaria os argumentos das actions).
- O browser envia uma server action por vez. `listCityNeighborhoods` espera o mapa por no máximo 15 s e devolve `unavailable`; a carga segue em segundo plano (`after`).
- `/buscar` é pública: fica fora do `matcher` do proxy. É a página inicial de quem está logado (`/` redireciona para lá) e o destino padrão depois do login (`DEFAULT_REDIRECT`). `/dashboard` é "Minha conta". O cabeçalho leva a tudo: "Buscar prestadores", "Oferecer serviços" (ou "Meu perfil", para quem já é prestador; `hasProviderProfile`), "Minha conta" e "Sair"; abaixo de 640 px os três primeiros viram ícones.
- Estado da busca na URL: `servico` sempre; por distância, `raio` e `ordem`; por bairro, `local` (id de `geo_place`). A URL é atualizada com `history.replaceState`.
- A localização do cliente só é pedida por clique (pin ou "Distância"); ao abrir, só é usada se a permissão já estiver concedida.
- Telas que mostram bairros trazem o crédito "© OpenStreetMap".
- Avaliação: tabela `review`, uma por (cliente, prestador); avaliar de novo edita. Só avalia quem está logado, não é o dono e tem `contact_event` com o próprio `user_id` para aquele prestador. Regras e mensagens só em `src/lib/reputation.ts` (`parseReview`), usadas pelo dialog e pela action `submitReview`.
- `rating_average` e `rating_count` de `provider_profile` são cache: só `submitReview` os grava, recalculando com `computeReputation` sobre todas as notas do prestador na mesma transação (linha do perfil com `for update`). O `seed-demo` grava notas direto, sem linhas em `review`.
- Avaliador aparece só com primeiro nome e inicial do sobrenome (`reviewerName`).
- Telefone do prestador e IP da sessão são gravados cifrados (`encryptField` de `src/lib/crypto.ts`, AES-256-GCM, chave em `DATA_ENCRYPTION_KEY`). Todo ponto novo que grave `provider_profile.phone` cifra antes; só `getOwnProviderProfile` e `beginContact` decifram. Não comparar nem filtrar por `phone` em SQL.
- Retenção: IP e user agent das sessões viram `null` 90 dias depois da criação (`runRetention` em `src/lib/retention-job.ts`, chamada pelo script `src/db/retention.ts` e pela rota do cron; prazo em `src/lib/retention.ts`). Dado novo de localização de pessoa precisa entrar nessa rotina e em `docs/seguranca-dados.md`.
- Produção local: detalhes em `docs/deploy.md`. O Better Auth usa `AUTH_ALLOWED_HOSTS` (hosts exatos; a URL base sai do host da request) em vez de `BETTER_AUTH_URL`. Arquivos montados um a um no nginx só são relidos recriando o container (`up -d --force-recreate nginx`).
- Deploy em nuvem: detalhes em `docs/deploy-nuvem.md`. Na Vercel o build é `deploy/vercel-build.sh` (em produção aplica schema, seed e `encrypt.ts` por `DATABASE_URL_UNPOOLED` antes do `next build`), `output: "standalone"` fica desligado (`process.env.VERCEL`) e o `Dockerfile` não é usado. `/api/cron/retention` só responde com `Authorization: Bearer $CRON_SECRET` e não devolve nada além de contagens.
- `/api/health` é pública e fica fora do `matcher` do proxy; não deve devolver nada além de estado.
- Erros do Better Auth são exibidos via `authErrorMessage` (`src/lib/auth-errors.ts`), nunca `error.message`.
- Sem provedor de e-mail ainda: o link de reset de senha é apenas logado no console em `src/lib/auth.ts`.
- Comentários no código só quando realmente necessário.

<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
