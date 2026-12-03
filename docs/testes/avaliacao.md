# Roteiro de teste — avaliação e reputação (AT20)

Roteiro manual. Executar por inteiro, na ordem, e preencher a coluna "OK / Falhou" e o registro de execução no fim. A numeração continua a dos outros roteiros.

O cálculo da reputação (média e contagem) e a validação da avaliação têm testes unitários: `pnpm test` (`src/lib/reputation.test.ts`). Rodar antes do roteiro.

## Regras

- Só avalia quem está logado e já tem um evento de contato (WhatsApp ou telefone) **logado** com aquele prestador. O dono do perfil não avalia a si mesmo.
- Uma avaliação por cliente e prestador (`review_provider_user_uidx`); avaliar de novo edita a anterior.
- Nota inteira de 1 a 5 (validada no cliente, na action e por `CHECK` no banco); comentário opcional, até 500 caracteres.
- A cada avaliação salva, `rating_average` (duas casas) e `rating_count` de `provider_profile` são recalculados a partir de todas as linhas de `review` do prestador, na mesma transação, com a linha do perfil travada (`for update`).
- A avaliação aparece com primeiro nome e inicial do sobrenome ("Ana S.").

## Pré-requisitos

1. `pnpm db:up`, `pnpm db:push`, `pnpm db:seed` e `pnpm db:seed:demo`.
2. `pnpm dev`.
3. Usar o prestador de demonstração **Eletro Mooca** (`/prestador/demo-provider-03`), que começa sem avaliações. Os outros prestadores de demonstração têm nota gravada direto no perfil, sem linhas em `review`; avaliar um deles troca essa nota pela calculada.
4. Duas contas de cliente: **Ana Beatriz Souza** e **Bruno Lima** (e-mails à escolha).

## Casos

| ID | Pré-condição | Passos | Resultado esperado | OK / Falhou |
|---|---|---|---|---|
| CT-122 | Deslogado | Abrir `/prestador/demo-provider-03` | Seção "Avaliações" com "Este prestador ainda não recebeu avaliações."; "Novo no ServiAqui" no cabeçalho; botão "Entrar para avaliar" levando a `/sign-in?redirectTo=%2Fprestador%2Fdemo-provider-03` | |
| CT-123 | Logado como Ana, sem contato com o prestador | Abrir o perfil | "Entre em contato pelo WhatsApp ou telefone para poder avaliar este prestador."; sem botão "Avaliar prestador" | |
| CT-124 | CT-123 | Clicar em **Ligar** (ou **Chamar no WhatsApp**) e voltar à aba | O botão "Avaliar prestador" aparece sem recarregar a página | |
| CT-125 | CT-124 | Abrir o dialog e clicar em **Publicar avaliação** sem escolher nota | "Escolha uma nota de 1 a 5 estrelas." embaixo das estrelas; nenhuma request | |
| CT-126 | CT-125 | Escolher 4 estrelas, comentar "Resolveu rápido o disjuntor." e publicar | Toast "Avaliação publicada."; o dialog fecha; "Ana S." com 4 estrelas e o comentário na lista; resumo "4,0 · 1 avaliação" na seção e no cabeçalho; botão vira "Editar sua avaliação" | |
| CT-127 | CT-126 | Editar para 2 estrelas e outro comentário | Toast "Avaliação atualizada."; resumo "2,0 · 1 avaliação" (a contagem não aumenta); uma só linha em `review` para Ana | |
| CT-128 | CT-127 | Logar como Bruno, entrar em contato e avaliar com 5 estrelas, sem comentário | Resumo "3,5 · 2 avaliações"; "Bruno L." listado só com as estrelas; no banco, `rating_average = 3.5` e `rating_count = 2` | |
| CT-129 | CT-128 | Abrir `/buscar?servico=eletricista&local=<id do lugar Mooca>` (ou buscar Eletricista no bairro Mooca, São Paulo/SP) | Card da Eletro Mooca com "3,5 (2)" | |
| CT-130 | Logado como o dono do perfil | Abrir o próprio perfil público | Avaliações visíveis, sem botão de avaliar nem aviso de contato | |
| CT-131 | Banco aberto (`docker compose exec db psql -U postgres -d serviaqui`) | `insert into review (id, provider_id, user_id, rating) select 'x', 'demo-provider-03', id, 9 from "user" limit 1;` | Erro `review_rating_check` | |
| CT-132 | Janela com 360 px | Abrir o dialog de avaliação | Dialog inteiro na tela; estrelas, comentário e botões utilizáveis | |
| CT-133 | — | Procurar o telefone do prestador nas respostas da página e da action de avaliação (aba Network) | Não aparece | |

## Registro de execução

| Data | Quem executou | Commit | Navegador | Resultado |
|---|---|---|---|---|
| 03/12/2026 | Claude Code, com script Playwright (execução automatizada, não manual) | `70a9993` | Chromium headless (Playwright), `pnpm dev` | CT-122 a CT-129, CT-131 e CT-132: OK |
| | | | | |

Observações da execução de 03/12/2026:

- `pnpm test`: 111 testes, todos passando. `pnpm typecheck`, `pnpm lint` e `pnpm build` sem erros.
- CT-124 foi feito pelo botão **Ligar**; o Chromium headless não abre o `tel:` e a página continua, com o botão de avaliar aparecendo pelo `refresh()` da action de contato.
- CT-129 conferido pela URL com o `local` do bairro Mooca: o card mostrou "3,5 (2)".
- CT-131 rodado direto no Postgres do Docker.
- **Não executado:** CT-130 (precisa logar como dono de um perfil), CT-133 e a navegação só por teclado no dialog. Falta uma passada manual.
- As contas de teste foram apagadas depois da execução e a nota da Eletro Mooca voltou a vazia.
