# Deploy (produção local)

Como subir o ServiAqui em modo de produção num computador com Docker: três réplicas do app atrás do nginx (load balancer e TLS), Postgres e, se for preciso acesso de fora da rede, um túnel público. Cobre as tasks T6.2, T6.6 e T6.8.

```
visitante ──HTTPS──> túnel (opcional) ─┐
                                        ├─> nginx ──> app ×3 ──> Postgres
este computador ──HTTPS :443 ──────────┘              └ retention (1x por dia)
```

Para publicar num endereço fixo, sem depender de um computador ligado, ver [`deploy-nuvem.md`](deploy-nuvem.md) (Vercel + Neon).

## Subir

```bash
pnpm prod:init        # gera .env.prod (segredos) e o certificado TLS; não sobrescreve
pnpm prod:up          # constrói as imagens e sobe tudo
pnpm prod:seed:demo   # opcional: prestadores de demonstração
```

Abrir `https://localhost`. Sem o `mkcert` instalado o certificado é autoassinado e o navegador pede confirmação; com o `mkcert` (rodar `mkcert -install` uma vez) ele é aceito direto.

| Comando | O que faz |
|---|---|
| `pnpm prod:ps` | Estado dos containers e dos healthchecks |
| `pnpm prod:logs` | Logs de todos os serviços |
| `pnpm prod:monitor` | Consulta `/api/health` a cada 5 s e conta as réplicas saudáveis; grava em `deploy/logs/monitor.log` |
| `pnpm prod:tunnel` | Abre o túnel público e mostra o endereço |
| `pnpm prod:loadtest` | Teste de carga com k6 (`prod:loadtest:smoke` para a versão curta) |
| `pnpm prod:retention` | Roda a anonimização de 90 dias na hora (`-- --dry-run` só conta) |
| `pnpm prod:down` | Derruba tudo; os dados ficam no volume `serviaqui-prod_pgdata` |

O `.env.prod` não vai para o git. Variáveis: `POSTGRES_PASSWORD`, `BETTER_AUTH_SECRET`, `DATA_ENCRYPTION_KEY`, `APP_REPLICAS` (padrão 3), `HTTP_PORT`/`HTTPS_PORT` (80/443), `AUTH_ALLOWED_HOSTS` e `GEO_USER_AGENT` (trocar o contato; vazio, os bairros não são carregados do mapa).

**Guarde uma cópia da `DATA_ENCRYPTION_KEY`.** Sem ela os telefones gravados não podem ser lidos.

Este compose (`compose.prod.yml`, projeto `serviaqui-prod`) é separado do de desenvolvimento (`docker-compose.yml`): bancos e volumes diferentes.

## Serviços

| Serviço | Papel |
|---|---|
| `db` | PostgreSQL 16. Sem porta publicada |
| `migrate` | Roda uma vez a cada `prod:up`: `drizzle-kit push`, seed das categorias e bairros e `encrypt.ts` (criptografa o que estiver em texto puro) |
| `app` | Next.js em modo `standalone`, `APP_REPLICAS` réplicas, usuário sem privilégios. Healthcheck em `/api/health` |
| `nginx` | TLS (1.2 e 1.3), HSTS, redirecionamento de HTTP para HTTPS e balanceamento round-robin |
| `retention` | Anonimização de localização: ao subir e uma vez por dia |
| `tunnel` | Só com `pnpm prod:tunnel` (perfil `tunnel`) |
| `k6` | Só com `pnpm prod:loadtest` (perfil `loadtest`) |

### Balanceamento e queda de réplica

O nginx resolve o nome `app` pelo DNS do Docker e refaz a lista a cada 5 s, então réplica nova entra e réplica morta sai sem reiniciar nada. No intervalo, a request que cair numa réplica morta é reenviada a outra. O cabeçalho de resposta `X-Served-By` mostra qual réplica atendeu.

Para demonstrar:

```bash
for i in 1 2 3 4 5 6; do curl -sk -o /dev/null -D - https://localhost/buscar | grep -i x-served-by; done
docker kill serviaqui-prod-app-2     # o site continua respondendo
pnpm prod:up                         # a réplica volta
```

Uma réplica cujo processo cai sozinha é reiniciada pelo Docker (`restart: unless-stopped`); a que é parada à mão (`docker kill`/`stop`) só volta com `pnpm prod:up`.

### Healthcheck e monitoramento

- `GET /api/health`: `200` com `{"status":"ok", "instance", "uptimeSeconds", "database": {"ok", "ms"}}`; `503` e `"status":"unavailable"` se o banco não responder em 2 s.
- Os containers `db`, `app` e `nginx` têm healthcheck; o nginx só sobe depois de as réplicas ficarem saudáveis.
- `pnpm prod:monitor` imprime uma linha por leitura: `OK`, `AVISO` (alguma réplica fora) ou `FALHA` (site ou banco fora). `sh deploy/monitor.sh --once` sai com código 1 em caso de falha.
- O log de acesso do nginx (`pnpm prod:logs`) traz status, tempo de resposta e réplica de cada request, com o IP truncado e sem query string.

## Acesso de fora da rede (túnel)

```bash
pnpm prod:tunnel
```

Sobe um [Cloudflare quick tunnel](https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/do-more-with-tunnels/trycloudflare/): uma conexão de saída deste computador que recebe um endereço `https://<aleatório>.trycloudflare.com`, com certificado válido. Não precisa de conta, IP público nem porta aberta no roteador. O script grava o host do túnel em `AUTH_ALLOWED_HOSTS` e recria as réplicas, porque o login só aceita os hosts dessa lista.

- O endereço **muda toda vez que o túnel sobe**. Rodar `pnpm prod:tunnel` de novo mostra o novo.
- O endereço pode levar cerca de um minuto para resolver no DNS depois de criado.
- O quick tunnel não tem garantia de disponibilidade e limita requisições simultâneas: serve para a apresentação, não para o teste de carga (que roda dentro da rede do compose).
- Para um endereço fixo, o caminho mais simples é o [deploy em nuvem](deploy-nuvem.md). Mantendo este computador como servidor, a alternativa é um túnel nomeado da Cloudflare num domínio próprio ou outro serviço (ngrok, Tailscale Funnel): basta apontá-lo para `http://nginx:8080` e pôr o host em `AUTH_ALLOWED_HOSTS`.

## Na noite da apresentação

O computador fica ligado em casa, sem ninguém por perto. Antes de sair:

1. Desligar suspensão e hibernação; pausar o Windows Update.
2. Deixar o Docker Desktop aberto e configurado para iniciar com o sistema. No WSL, o Docker precisa continuar rodando sem terminal aberto.
3. `pnpm prod:up`, `pnpm prod:seed:demo` e `pnpm prod:tunnel`; anotar o endereço.
4. Abrir o endereço no celular **pelo 4G**, fazer login e uma busca por distância (a localização exige HTTPS, que o túnel entrega).
5. Deixar um acesso remoto ao computador (por exemplo Tailscale + SSH) para reiniciar algo de longe.

Plano B: o mesmo `pnpm prod:init && pnpm prod:up && pnpm prod:tunnel` funciona em qualquer notebook com Docker, em poucos minutos. Último recurso: um vídeo do fluxo gravado antes.

## Limites conhecidos

- **Sem migrations:** o `migrate` usa `drizzle-kit push --force`, que aplica o schema direto. Para um projeto com dados de verdade seria preciso gerar migrations.
- **Sem backup automático** do volume do banco.
- **Túnel gratuito**, sem garantia de disponibilidade.
- **Réplica travada não é reiniciada:** o Docker Compose reinicia processo que cai, mas não container marcado como `unhealthy`. O nginx deixa de mandar tráfego para quem não responde e o monitor acusa.
- **Uma máquina só:** as réplicas dão tolerância a falha do processo, não da máquina, e dividem a mesma CPU.
