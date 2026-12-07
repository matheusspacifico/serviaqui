# Segurança dos dados (AT30 a AT32)

Como o ServiAqui protege dados em trânsito e em repouso e o que faz com dados de localização. Cobre as tasks T6.2 (TLS), T6.3 (AES-256) e T6.4 (anonimização em 90 dias). Senhas: [`seguranca-senhas.md`](seguranca-senhas.md).

O documento de cronograma não está no repositório; os requisitos abaixo são os do `docs/roadmap.md`.

## Em trânsito: TLS (T6.2 / AT30)

- O nginx termina o TLS (`deploy/nginx/templates/default.conf.template`): só TLS 1.2 e 1.3, HSTS de um ano, e a porta 80 só redireciona (308) para HTTPS.
- Certificado gerado por `pnpm prod:init`: com `mkcert` quando instalado, senão autoassinado. Pelo túnel, o visitante recebe o certificado público da Cloudflare.
- Atrás do nginx o cookie de sessão sai com `Secure` e prefixo `__Secure-`.
- Dentro da rede do Docker (nginx → app → Postgres, túnel → nginx) o tráfego é HTTP/TCP simples: não sai do computador.
- Pelo túnel, a Cloudflare termina o TLS e enxerga o conteúdo das requests, como qualquer CDN.
- No deploy em nuvem ([`deploy-nuvem.md`](deploy-nuvem.md)) a Vercel termina o TLS, com certificado emitido por ela e HTTP redirecionado para HTTPS, e a conexão do app com o Neon também é TLS (`sslmode=require`).

## Em repouso: AES-256-GCM (T6.3 / AT31)

| Dado | Onde | Tratamento |
|---|---|---|
| Telefone do prestador | `provider_profile.phone` | Criptografado |
| IP da sessão | `session.ip_address` | Criptografado; apagado em 90 dias |
| Senha | `account.password` | Hash scrypt (não é criptografia reversível) |
| Localização do cliente (coordenadas) | — | Nunca é gravada, logada nem posta na URL |
| Bairros de atendimento do prestador | `provider_area`, `geo_place` | Texto puro: é informação que o prestador publica no perfil |

Implementação em `src/lib/crypto.ts`:

- AES-256-GCM (`node:crypto`), chave de 32 bytes, IV aleatório de 12 bytes por valor, tag de 16 bytes.
- Valor gravado: `enc:v1:<iv>:<tag>:<dados>`, em base64url.
- O nome da coluna entra como dado autenticado (AAD): um valor copiado de outra coluna, adulterado ou cifrado com outra chave é recusado.
- A chave vem de `DATA_ENCRYPTION_KEY` (base64). Em produção local é gerada por `pnpm prod:init` no `.env.prod`; em desenvolvimento, `openssl rand -base64 32` no `.env`; na nuvem, é uma variável de ambiente do projeto na Vercel.

Onde é usado:

- **Gravação:** `saveProviderProfile` cifra o telefone; um hook do Better Auth (`databaseHooks.session.create.before` em `src/lib/auth.ts`) cifra o IP da sessão.
- **Leitura:** só em dois pontos, `getOwnProviderProfile` (o dono editando o perfil) e `beginContact` (monta o link de WhatsApp/telefone depois do clique). A página pública e a busca continuam sem consultar a coluna.
- **Bancos antigos:** `pnpm db:encrypt` cifra as linhas ainda em texto puro (idempotente). Em produção local o serviço `migrate` roda isso a cada subida; na nuvem, o build de produção (`deploy/vercel-build.sh`). Enquanto não roda, `decryptField` devolve o texto puro como está.

Limites:

- A chave fica numa variável de ambiente, no mesmo computador que o banco (na nuvem, na Vercel, separada do banco, que fica no Neon). Protege contra vazamento do banco (dump, backup, volume copiado), não contra quem controla o servidor.
- Não há rotação de chave; o prefixo `v1` existe para permitir isso depois.
- Perder a chave é perder os telefones: os prestadores teriam de informá-los de novo.
- O disco do Postgres não é criptografado; só as duas colunas acima.
- O IP cifrado não é usado pelo app para nada; fica só como registro da sessão.

Testes: `src/lib/crypto.test.ts` (ida e volta, IV aleatório, chave errada, adulteração, contexto errado, chave inválida).

## Retenção e anonimização de localização (T6.4 / AT32)

O que existe de localização de pessoas:

| Dado | Retenção |
|---|---|
| Coordenadas do cliente na busca | Não são guardadas (ver spec da Fase 3) |
| IP e user agent da sessão (`session`) | 90 dias a partir da criação da sessão; depois viram `null`. Sessão expirada é apagada |
| IP no log de acesso do nginx | Gravado já truncado (IPv4 sem o último octeto) e sem query string; o log é rotacionado (3 arquivos de 10 MB) |
| Bairros do prestador | Enquanto o perfil existir (dado público do perfil) |

- Prazo e regra: `src/lib/retention.ts` (`LOCATION_RETENTION_DAYS = 90`), com testes em `retention.test.ts`.
- Execução: `runRetention` (`src/lib/retention-job.ts`), chamada pelo script `src/db/retention.ts` e pela rota `GET /api/cron/retention`. Na nuvem, o cron da Vercel chama a rota uma vez por dia, com `CRON_SECRET`. Em produção local o serviço `retention` roda ao subir e a cada 24 h; à mão, `pnpm prod:retention` (ou `pnpm db:retention` em desenvolvimento). `--dry-run` só conta.
- O que roda fica registrado no log do serviço: data, corte e quantidades.

Limites: a anonimização não alcança backups (não há backup automático) nem os logs do túnel da Cloudflare, que seguem a política dela.
