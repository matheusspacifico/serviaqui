# ServiAqui

Marketplace de prestadores de serviço. Projeto de faculdade.

O repositório contém a autenticação (cadastro, login, recuperação de senha), o perfil do prestador (cadastro e edição em `/dashboard/prestador`, página pública em `/prestador/[id]`), a busca de prestadores em `/buscar` (por distância ou por bairro), o contato por WhatsApp ou telefone, a avaliação com reputação o ambiente de produção local (réplicas atrás do nginx com HTTPS) e a configuração para deploy em nuvem (Vercel + Neon).

## Stack

- Next.js (App Router) + TypeScript
- Tailwind CSS + shadcn/ui
- Better Auth (e-mail/senha)
- Drizzle ORM + PostgreSQL (Docker)
- pnpm

## Pré-requisitos

- Node.js 20 ou superior
- pnpm (`corepack enable` ou `npm i -g pnpm`)
- Docker Desktop aberto (com integração WSL, se estiver no Windows)

## Instalação

```bash
pnpm install
```

## Variáveis de ambiente

Copie o exemplo e ajuste se necessário:

```bash
cp .env.example .env
```

| Variável | Descrição |
|---|---|
| `DATABASE_URL` | Conexão com o Postgres. O valor do exemplo já aponta pro container do Docker. |
| `BETTER_AUTH_SECRET` | Chave usada pelo Better Auth. Gere uma com `openssl rand -base64 32`. |
| `BETTER_AUTH_URL` | URL base da aplicação. Em desenvolvimento, `http://localhost:3000`. |
| `DATA_ENCRYPTION_KEY` | Chave AES-256 do telefone do prestador e do IP da sessão. Gere com `openssl rand -base64 32`. Trocar a chave torna ilegíveis os telefones já gravados. |
| `OVERPASS_URL` | Endereço da API Overpass (OpenStreetMap), de onde vêm os bairros de cada cidade. Opcional; o valor do exemplo é o padrão. |
| `GEO_USER_AGENT` | Identificação do app nas consultas ao Overpass. Troque o contato pelo seu. Vazio, os bairros não são carregados do mapa. |

## Banco de dados

Subir o Postgres:

```bash
pnpm db:up
```

Criar as tabelas no banco a partir de `src/db/schema.ts`:

```bash
pnpm db:push
```

Gravar as categorias de serviço e os bairros das cidades que já vêm no repositório (hoje, São Carlos/SP). Pode rodar mais de uma vez; não duplica:

```bash
pnpm db:seed
```

Gravar prestadores fictícios em São Paulo e Campinas, para testar a busca sem depender do mapa (rodar depois do `db:seed`; `--clean` remove o que o script criou):

```bash
pnpm db:seed:demo
```

Ligar os bairros dos perfis já cadastrados aos lugares do mapa e carregar os bairros das cidades deles (só é preciso em bancos que já tinham perfis antes da busca; `--reload` força nova carga das cidades):

```bash
pnpm db:places
```

Abrir o Drizzle Studio pra inspecionar os dados:

```bash
pnpm db:studio
```

Derrubar o banco (os dados ficam no volume `pgdata`):

```bash
pnpm db:down
```

## Rodando o projeto

```bash
pnpm dev
```

Acesse http://localhost:3000.

Outros comandos:

```bash
pnpm build       # build de produção
pnpm start       # roda o build
pnpm lint        # ESLint
pnpm typecheck   # tsc --noEmit
pnpm test        # testes unitários dos módulos puros de src/lib
pnpm db:encrypt  # cifra telefones e IPs ainda em texto puro (idempotente)
pnpm db:retention # anonimização de 90 dias no banco de desenvolvimento (--dry-run só conta)
pnpm data:municipalities # regenera src/data/municipalities.json (já vem commitado)
pnpm db:generate # gera migrations SQL a partir do schema (não usado por enquanto)
```

## Testando a autenticação

O roteiro de teste de cadastro, login, rotas e recuperação de senha está em [`docs/testes/autenticacao.md`](docs/testes/autenticacao.md).

Ainda não há provedor de e-mail configurado: **o link de redefinição de senha aparece no terminal onde o `pnpm dev` está rodando**.

## Testando o perfil do prestador

`pnpm test` roda os testes unitários de telefone, valor por hora e bairros. O roteiro manual de cadastro, edição e página pública está em [`docs/testes/perfil-prestador.md`](docs/testes/perfil-prestador.md).

## Testando a busca

`pnpm test` cobre o cálculo de distância, a validação da busca, a lista de municípios e o critério de ordenação. O roteiro manual, com os prestadores de demonstração e as distâncias esperadas, está em [`docs/testes/busca.md`](docs/testes/busca.md); ele precisa do `pnpm db:seed:demo`.

## Dados de localização

- **Municípios:** `src/data/municipalities.json` traz os 5.571 municípios do Brasil (código IBGE, nome, UF e coordenadas da sede). Foi gerado em 13/11/2026 por `pnpm data:municipalities` a partir do repositório [kelvins/municipios-brasileiros](https://github.com/kelvins/municipios-brasileiros) (licença MIT), que deriva de dados públicos do IBGE. O app nunca baixa esse arquivo em tempo de execução.
- **Cidades pré-carregadas:** `src/data/preloaded-cities.json` guarda os bairros de São Carlos/SP (285, extraídos do OpenStreetMap em 13/11/2026). O `pnpm db:seed` grava esses bairros, então a cidade funciona na hora, sem consultar o mapa. Para incluir outra cidade: abrir a cidade em `/buscar` (para carregá-la do mapa) e rodar `pnpm data:city SP "Nome da Cidade"`.
- **Bairros:** vêm do [OpenStreetMap](https://www.openstreetmap.org/copyright) pela API Overpass, uma consulta por cidade, na primeira vez que alguém precisa dela. O resultado fica nas tabelas `geo_place` e `geo_city` e não é consultado de novo. O Overpass recebe só o código IBGE do município.

## Produção local (deploy)

Três réplicas do app atrás do nginx (HTTPS e balanceamento), Postgres, anonimização diária e, se preciso, um túnel público:

```bash
pnpm prod:init     # gera .env.prod e o certificado
pnpm prod:up       # sobe tudo em https://localhost
pnpm prod:tunnel   # opcional: endereço público para acessar de fora
```

Passo a passo, comandos de monitoramento e teste de carga, e o roteiro para a noite da apresentação: [`docs/deploy.md`](docs/deploy.md). Roteiro de teste dos requisitos não funcionais: [`docs/testes/nao-funcionais.md`](docs/testes/nao-funcionais.md).

## Deploy em nuvem

O mesmo código roda na Vercel (plano Hobby) com Postgres no Neon (plano Free), os dois na mesma região (hoje `iad1`/`aws-us-east-1`), em https://serviaqui-one.vercel.app. O `vercel.json` define o build (`deploy/vercel-build.sh`, que aplica o schema e o seed a cada deploy de produção), a região e o cron diário da anonimização. Passo a passo, variáveis de ambiente e domínio próprio: [`docs/deploy-nuvem.md`](docs/deploy-nuvem.md).

```bash
pnpm cloud:env         # baixa as variáveis de produção para .env.cloud
pnpm cloud:seed:demo   # prestadores de demonstração no banco da nuvem
pnpm cloud:retention   # anonimização de 90 dias na hora
```

Quem já tinha o projeto rodando antes da Fase 6 precisa acrescentar `DATA_ENCRYPTION_KEY` ao `.env` e rodar `pnpm db:encrypt` uma vez, para cifrar os telefones já gravados.

## Segurança e privacidade

- Senhas: [`docs/seguranca-senhas.md`](docs/seguranca-senhas.md).
- TLS, criptografia AES-256 e anonimização em 90 dias: [`docs/seguranca-dados.md`](docs/seguranca-dados.md).
- Checklist da LGPD, com o que falta: [`docs/lgpd.md`](docs/lgpd.md).
