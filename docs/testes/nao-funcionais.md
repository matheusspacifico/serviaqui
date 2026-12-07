# Roteiro de teste — requisitos não funcionais (Fase 6)

Cobre desempenho do cadastro (AT27–AT29), TLS (AT30), criptografia (AT31), anonimização (AT32), réplicas e balanceamento (AT21–AT22), carga (AT23) e healthcheck/monitoramento (AT24–AT26). A numeração continua a dos outros roteiros.

Os módulos puros têm testes unitários: `pnpm test` (`src/lib/crypto.test.ts`, `src/lib/retention.test.ts`). Rodar antes do roteiro.

## Pré-requisitos

1. Docker rodando; `pnpm prod:init`, `pnpm prod:up` e `pnpm prod:seed:demo` ([`docs/deploy.md`](../deploy.md)).
2. `psql` do banco de produção local: `docker compose -f compose.prod.yml --env-file .env.prod exec db psql -U postgres -d serviaqui`.
3. Para o CT-134: Playwright do `@playwright/cli` global (`npm i -g @playwright/cli`).
4. Os exemplos usam `https://localhost`; com outra porta em `HTTPS_PORT`, acrescentar a porta.

## Casos

### Desempenho do cadastro (T6.1)

| ID | Passos | Resultado esperado | OK / Falhou |
|---|---|---|---|
| CT-134 | `BASE_URL=https://localhost pnpm perf:profile` | 5 execuções; todas abaixo de 30 s (`"under30s": true`); o script sai com código 0 | |
| CT-135 | Com uma pessoa que nunca viu a tela: conta nova, cronometrar do primeiro toque no formulário de prestador até o aviso "Perfil criado.", só com os campos obrigatórios | Menos de 30 s (anotar o tempo) | |

### Deploy, réplicas e balanceamento (T6.6)

| ID | Passos | Resultado esperado | OK / Falhou |
|---|---|---|---|
| CT-136 | `pnpm prod:ps` | `db`, 3× `app` e `nginx` como `healthy`; `retention` rodando; `migrate` encerrado | |
| CT-137 | Seis vezes: `curl -sk -o /dev/null -D - https://localhost/buscar \| grep -i x-served-by` | Três endereços diferentes, alternando | |
| CT-138 | Criar conta e abrir `/dashboard` várias vezes | Sempre logado, qualquer que seja a réplica | |
| CT-139 | `docker kill serviaqui-prod-app-2` e, em seguida, 40 requests a `/buscar` | Todas `200`; nenhuma `502` | |
| CT-140 | `docker exec serviaqui-prod-app-1 kill 1`; esperar 10 s; `pnpm prod:ps` | O Docker reinicia a réplica sozinho | |
| CT-141 | `POST /api/auth/sign-in/email` com `Origin: http://evil.example` | `403` | |

### TLS (T6.2)

| ID | Passos | Resultado esperado | OK / Falhou |
|---|---|---|---|
| CT-142 | `curl -s -o /dev/null -w '%{http_code} %{redirect_url}' http://localhost/buscar` | `308` para `https://localhost/buscar` | |
| CT-143 | `curl -sk -D - -o /dev/null https://localhost/buscar` | `HTTP/2 200` e `strict-transport-security: max-age=31536000` | |
| CT-144 | `openssl s_client -connect localhost:443 -tls1_1 </dev/null` | Falha de handshake (só TLS 1.2 e 1.3) | |
| CT-145 | Fazer login em `https://localhost` e ver o cookie no DevTools | `__Secure-better-auth.session_token`, `Secure` e `HttpOnly` | |
| CT-146 | `pnpm prod:tunnel`; abrir o endereço num celular pelo 4G; login e busca por distância | Cadeado válido; login funciona; o navegador pede a localização e a busca ordena por distância | |

### Criptografia (T6.3)

| ID | Passos | Resultado esperado | OK / Falhou |
|---|---|---|---|
| CT-147 | Criar um perfil de prestador com telefone `11912345678`; no banco, `select phone from provider_profile order by created_at desc limit 1;` | Valor começa com `enc:v1:`; os dígitos não aparecem | |
| CT-148 | `select count(*) from provider_profile where phone not like 'enc:v1:%';` | `0` | |
| CT-149 | Abrir `/dashboard/prestador` como dono | Telefone `(11) 91234-5678` no campo | |
| CT-150 | Abrir o perfil público e clicar em **Ligar** (aba Network) | A página não contém o telefone; a resposta da action traz `tel:+5511912345678` | |
| CT-151 | `select ip_address from session order by created_at desc limit 1;` | Começa com `enc:v1:` | |
| CT-152 | No banco, trocar o último caractere do `phone` de um perfil e clicar em **Ligar** nele | "Não foi possível iniciar o contato agora."; o erro de autenticação do valor aparece no log do app. Desfazer a troca | |

### Anonimização (T6.4)

| ID | Passos | Resultado esperado | OK / Falhou |
|---|---|---|---|
| CT-153 | Inserir três sessões de teste: uma criada há 91 dias, uma há 89 dias e uma expirada ontem (todas com `ip_address` e `user_agent`); `pnpm prod:retention -- --dry-run` | `a_remover=1`, `a_anonimizar=1`; nada muda no banco | |
| CT-154 | `pnpm prod:retention` | A de 91 dias fica com `ip_address` e `user_agent` nulos; a de 89 dias, intacta; a expirada, apagada | |
| CT-155 | `pnpm prod:retention` de novo | Zero linhas alteradas | |
| CT-156 | `docker compose -f compose.prod.yml --env-file .env.prod logs retention` | Uma linha `[retention]` da subida, com data e corte | |
| CT-157 | `pnpm prod:logs` depois de abrir `/buscar?servico=eletricista` | Linha do nginx com IP terminado em `.0` e sem a query string | |

### Carga (T6.7)

| ID | Passos | Resultado esperado | OK / Falhou |
|---|---|---|---|
| CT-158 | `pnpm prod:loadtest:smoke` | Todos os limites com ✓ | |
| CT-159 | `pnpm prod:loadtest` (~3 min, até 100 usuários virtuais) | `http_req_failed` < 1%; p95 < 800 ms; checks > 99%; resumo em `tests/load/results/summary.json` | |
| CT-160 | Depois do CT-159: contar `upstream=` no log do nginx | Requests divididas por igual entre as três réplicas | |

### Healthcheck e monitoramento (T6.8)

| ID | Passos | Resultado esperado | OK / Falhou |
|---|---|---|---|
| CT-161 | `curl -sk https://localhost/api/health` | `200`, `"status":"ok"`, `"database":{"ok":true` | |
| CT-162 | `sh deploy/monitor.sh --once` | Linha `OK` com `replicas=3/3 db=healthy nginx=healthy`; código de saída 0 | |
| CT-163 | Derrubar uma réplica e rodar o CT-162 | Linha `AVISO` com `replicas=2/3` | |
| CT-164 | Parar o banco (`... stop db`); `curl -sk https://localhost/api/health`; CT-162 | `503` com `"status":"unavailable"`; monitor em `FALHA`, código 1. Subir o banco de novo: volta a `OK` | |
| CT-165 | `curl -sk -o /dev/null -w '%{http_code}' https://localhost/nginx-status` | `404` (o status do nginx só responde dentro do container) | |

## Registro de execução

| Data | Quem executou | Commit | Ambiente | Resultado |
|---|---|---|---|---|
| 07/12/2026 | Claude Code, por linha de comando e script Playwright (execução automatizada, não manual) | `b154142` | WSL2 (12 núcleos, 11 GB), Docker 29.9, portas 8080/8443, Chromium headless | CT-134, CT-136 a CT-145 e CT-147 a CT-165: OK. CT-146 parcial. CT-135 **não executado** |
| | | | | |

Observações da execução de 07/12/2026:

- `pnpm test`: 128 testes, todos passando. `pnpm typecheck`, `pnpm lint` e `pnpm build` sem erros.
- **CT-134:** 5 execuções, de 6,5 s a 8,8 s (mediana 6,5 s), com digitação simulada a 120 ms por tecla e 600 ms de pausa entre campos. Entre o clique em "Criar perfil" e o aviso: 53 a 67 ms. **Não é uma medição com uma pessoa**: mostra que o sistema não é o gargalo; o CT-135 continua pendente.
- **CT-139:** três rodadas, matando uma réplica diferente em cada: 120 requests, todas `200`. Sem a segunda tentativa do nginx (`@retry`) aparecia uma `502` por rodada.
- **CT-146 (parcial):** pelo endereço do túnel, o script do CT-134 rodou inteiro no Chromium deste computador (cadastro, criação de perfil em 6,7 s, edição e contato), e o IP gravado na sessão foi o do visitante, não o do container. **Falta** abrir num celular pelo 4G e testar a busca por distância com a localização do aparelho.
- **CT-152:** feito no prestador de demonstração `demo-provider-03`, com script Playwright; a mensagem apareceu e o log do app registrou `[contact] Falha ao iniciar contato`. O valor original foi restaurado.
- **CT-159 (k6 2.4.0):** 8.691 requests em 2 min 50 s, pico de 100 usuários virtuais com 1 s de pausa entre páginas (cerca de 47 req/s). Falhas: 0%. Duração: média 6 ms, p95 10,8 ms, p99 14,2 ms, máximo 2,54 s (uma request de busca). Por página, p95: busca 8,9 ms, perfil 12,9 ms, health 2,9 ms.
- **CT-160:** 2.933 requests em cada réplica.
- **Leitura do resultado de carga:** o k6 rodou na mesma máquina que o app, o banco tinha só os 15 prestadores de demonstração e o cenário cobre páginas públicas de leitura (a busca por distância é uma server action e não entrou). Os números valem como evidência de que o conjunto aguenta 100 usuários simultâneos navegando, não como capacidade máxima.
- **CT-164:** com o banco parado o `/api/health` respondeu `503` em 2 s.
- As contas e sessões criadas nos testes foram apagadas no fim.
