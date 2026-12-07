# Deploy em nuvem (Vercel + Neon)

Como publicar o ServiAqui num endereço fixo, sem depender de um computador ligado: o app na [Vercel](https://vercel.com) (plano Hobby) e o Postgres no [Neon](https://neon.com) (plano Free), os dois na região de São Paulo. Custo: só o domínio, e ele é opcional.

A produção local ([`deploy.md`](deploy.md)) continua valendo: é nela que ficam as réplicas, o nginx e o teste de carga da Fase 6. Os dois ambientes usam o mesmo código.

```
visitante ──HTTPS──> Vercel (gru1) ──TLS──> Neon (aws-sa-east-1)
                        └ cron diário: /api/cron/retention
```

Publicado em **https://www.serviaqui.space** (`serviaqui.space` redireciona para o `www`). O endereço `*.vercel.app` do projeto foi removido.

## O que muda em relação à produção local

| Produção local | Na nuvem |
|---|---|
| nginx: TLS e balanceamento | A Vercel termina o TLS (certificado automático) e escala as instâncias sozinha |
| `app` ×3 (imagem Docker `standalone`) | Função Node.js da Vercel em `gru1`; o `Dockerfile` não é usado |
| `db` (container) | Projeto Neon; desliga depois de 5 min ocioso e religa na request seguinte (cerca de 1 s) |
| `migrate` a cada `prod:up` | `deploy/vercel-build.sh`, a cada deploy de produção: `drizzle-kit push --force`, seed e `encrypt.ts` |
| `retention` (laço de 24 h) | Cron da Vercel, 1x por dia, em `GET /api/cron/retention` |
| `.env.prod` | Variáveis de ambiente do projeto na Vercel |
| Túnel da Cloudflare | Não precisa: o endereço já é público |

## Passo a passo

Pré-requisitos: conta na Vercel (login com o GitHub), o repositório no GitHub e a CLI (`pnpm add -g vercel@latest`, depois `vercel login`).

### 1. Criar o projeto

```bash
vercel link        # cria o projeto "serviaqui" e liga esta pasta a ele
vercel git connect # deploy automático a cada push na main
```

Também dá para fazer pelo painel: **Add New → Project** e importar o repositório. O `vercel.json` já define o comando de build, a região (`gru1`) e o cron; não é preciso mudar nada nas configurações de build.

### 2. Criar o banco (Neon)

```bash
vercel integration add neon --name serviaqui-db --billing-plan free_v3 --meta region=gru1 --meta auth=false
```

Ou, no painel do projeto, **Storage → Create Database → Neon**. Escolher o plano **Free** e a região **São Paulo (`aws-sa-east-1`)**: a região do banco não pode ser trocada depois. Ligar o banco ao projeto nos ambientes Production e Preview.

A integração grava as variáveis sozinha. O app usa duas:

- `DATABASE_URL`: conexão pelo pooler (host com `-pooler`), usada pelo app.
- `DATABASE_URL_UNPOOLED`: conexão direta, usada só pelo build para aplicar o schema.

Sem `--meta region=gru1` a CLI cria o banco nos EUA (`aws-us-east-1`). O banco publicado hoje é o `serviaqui-db`, em São Paulo, ao lado do app (`regions: ["gru1"]` no `vercel.json`).

### 3. Variáveis de ambiente

Em **Settings → Environment Variables** (ou `vercel env add NOME production`):

| Variável | Valor |
|---|---|
| `BETTER_AUTH_SECRET` | `openssl rand -base64 32` |
| `DATA_ENCRYPTION_KEY` | `openssl rand -base64 32`. **Guardar uma cópia**: sem ela os telefones gravados não podem ser lidos |
| `CRON_SECRET` | `openssl rand -hex 32`. A Vercel envia esse valor ao chamar o cron |
| `AUTH_ALLOWED_HOSTS` | Hosts pelos quais o site é acessado, separados por vírgula: o endereço `<projeto>.vercel.app` e, com domínio próprio, `seudominio.xyz,www.seudominio.xyz`. Hoje: `www.serviaqui.space,serviaqui.space` |
| `GEO_USER_AGENT` | `ServiAqui/0.1 (projeto academico; contato: seu-email@exemplo.com)`, com um contato real. Vazio, os bairros não são carregados do mapa |

Gerar segredos novos: não reaproveitar os do `.env.prod`. `BETTER_AUTH_URL` não é usada (a URL base sai do host da request, limitada a `AUTH_ALLOWED_HOSTS`). O login só funciona nos hosts dessa lista; depois de alterá-la é preciso um novo deploy.

### 4. Primeiro deploy

```bash
git push origin main   # com o repositório conectado
# ou, direto da pasta:
vercel --prod
```

O build de produção aplica o schema, grava as categorias e os bairros de São Carlos e só então roda o `next build`. Conferir:

```bash
curl -s https://www.serviaqui.space/api/health
# {"status":"ok", ..., "database":{"ok":true,"ms":...}}
```

### 5. Dados de demonstração (opcional)

```bash
pnpm cloud:env         # baixa as variáveis de produção para .env.cloud (fora do git)
pnpm cloud:seed:demo   # prestadores fictícios em São Paulo e Campinas
```

O `.env.cloud` contém a senha do banco e a chave de criptografia: apagar depois de usar. Variáveis marcadas como *Sensitive* na Vercel não são baixadas; nesse caso, preencher o `.env.cloud` à mão (`DATABASE_URL` com o valor de `DATABASE_URL_UNPOOLED` e `DATA_ENCRYPTION_KEY`).

### 6. Domínio próprio (opcional)

O endereço `https://<projeto>.vercel.app` já vem com HTTPS e é fixo. Para um domínio próprio:

1. Comprar o domínio (na Namecheap, `.xyz`, `.site` e `.online` costumam sair por 1 a 3 dólares no primeiro ano; a renovação é mais cara, então desligar a renovação automática).
2. Na Vercel, **Settings → Domains → Add**: informar `seudominio.xyz`. A Vercel sugere incluir também o `www` e redirecionar um para o outro.
3. A tela mostra os registros de DNS a criar: um **A** para o domínio raiz e um **CNAME** para o `www`. Copiar os valores exatos dali (são próprios de cada projeto).
4. Na Namecheap, **Domain List → Manage → Advanced DNS**: apagar os registros de estacionamento que vêm por padrão e criar os dois (`@` para o A, `www` para o CNAME).
5. Esperar a Vercel validar (minutos, às vezes algumas horas) e emitir o certificado.
6. Incluir o domínio em `AUTH_ALLOWED_HOSTS` e fazer um novo deploy (`vercel --prod` ou **Redeploy** no painel).

Depois disso, criar uma conta, cadastrar um prestador e fazer uma busca por distância pelo celular.

## Operação

| Tarefa | Como |
|---|---|
| Logs | `vercel logs <url-do-deploy>` ou a aba **Logs** do projeto |
| Estado | `GET /api/health` |
| Voltar a versão anterior | `vercel rollback` ou **Instant Rollback** no painel (não desfaz mudança de schema) |
| Retenção na hora | `pnpm cloud:retention` (`-- --dry-run` só conta) |
| Conferir o cron | **Settings → Cron Jobs** no painel; a execução aparece nos logs como `[retention] ...` |
| Banco | Console do Neon (SQL Editor, uso do plano) |
| Tirar do ar | Apagar o projeto na Vercel e o projeto no Neon |

O cron é declarado em `vercel.json` (`0 6 * * *`, 3h de Brasília). No plano Hobby ele roda uma vez por dia, em algum momento dentro daquela hora. A rota só responde com `Authorization: Bearer $CRON_SECRET`; sem o segredo configurado, recusa tudo.

## Limites conhecidos

- **Sem migrations:** como na produção local, o build usa `drizzle-kit push --force`. Uma mudança de schema que apague coluna é aplicada sem perguntar.
- **Previews usam o banco de produção**, a menos que a integração do Neon esteja configurada para criar um branch por preview. O build de preview não mexe no schema.
- **Primeira request lenta:** com o banco desligado por ociosidade, a primeira consulta leva cerca de 1 s a mais. Antes da apresentação, abrir o site uma vez.
- **Limites do plano gratuito:** Neon Free (100 CU-horas e 5 GB de tráfego por mês, 1 GB de dados; estourando, o banco é suspenso até o mês seguinte) e Vercel Hobby (uso pessoal, não comercial).
- **Fila do Overpass por instância:** o limite de 1 consulta/s ao mapa vale dentro de cada instância. Com o tráfego de um projeto acadêmico há uma instância só.
- **Réplicas e balanceamento não aparecem:** a Vercel escala sozinha e não expõe réplicas. A demonstração de queda de réplica, o `X-Served-By` e o teste de carga continuam sendo da produção local.
- **Operadores:** os dados passam a ficar com a Vercel e o Neon (empresas dos EUA), mesmo com o processamento em São Paulo. Ver [`lgpd.md`](lgpd.md).

## Alternativas consideradas

| Plataforma | Por que não |
|---|---|
| Railway | Aproveitaria o `Dockerfile` como está, mas depois do período de teste custa 5 dólares por mês (plano Hobby) |
| Render | Gratuito, mas o serviço web dorme depois de 15 min sem acesso (volta em cerca de 1 min) e o Postgres gratuito expira 30 dias depois de criado |
