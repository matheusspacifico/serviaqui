# Spec — Fase 5: Avaliação (pacote 3.1)

Cobre as tasks T5.1 a T5.5 do `docs/roadmap.md` (atividades AT18, AT19 e AT20).

O documento de cronograma não está no repositório; o texto das ATs foi inferido do roadmap. Esta spec foi escrita junto com a implementação da branch `fase-5-avaliacao` e descreve o que foi entregue.

## Situação atual (antes da fase)

- `provider_profile` já tem `rating_average` (`double precision`, nulo) e `rating_count` (`integer`, padrão 0), criados na Fase 2 e usados pela busca da Fase 3 (`adjustedRating` em `src/lib/ranking.ts`, média bayesiana com prior 4,0 e peso 5). Nada grava esses campos além do `seed-demo`.
- A Fase 4 registra cada clique em "Chamar no WhatsApp" ou "Ligar" em `contact_event`, com `user_id` quando há sessão. A T4.3 foi descrita como "base para liberar avaliação".
- `RatingStars` já existe, nos modos leitura (`role="img"`) e entrada (`role="radiogroup"`), e aparece no `ProviderCard` e na vitrine.
- A página pública `/prestador/[id]` mostra o `Badge` "Novo no ServiAqui" fixo no cabeçalho.
- Não há componente de dialog no projeto.

## Decisões

| Tema | Decisão | Motivo |
|---|---|---|
| Quem pode avaliar | Conta logada, que não é dona do perfil e tem pelo menos um `contact_event` com o próprio `user_id` para aquele prestador | A T4.3 registra o contato justamente para isso; reduz avaliações de quem nunca falou com o prestador |
| Contato deslogado | Não libera avaliação (o evento fica com `user_id` nulo) | Não há como ligar o evento à conta depois |
| Quantas avaliações | Uma por (cliente, prestador), garantida por índice único. Avaliar de novo edita a anterior | Evita que um cliente infle ou derrube a nota com várias entradas |
| Nota | Inteiro de 1 a 5, obrigatório. Validado no cliente, na action e por `CHECK` no banco | Padrão de mercado; o `CHECK` protege contra escrita fora da action |
| Comentário | Opcional, até 500 caracteres, aparado; vazio vira `null`; `\r\n` vira `\n` | Mesmo limite da descrição do perfil; nota sem texto já é útil |
| Onde avaliar | Dialog na página pública do prestador, aberto por um botão na seção "Avaliações" | O cliente chega ao perfil para entrar em contato; não exige tela nova nem rota logada nova |
| Média e contagem (T5.3) | Continuam em `provider_profile` como cache. A cada avaliação salva, recalcula a partir de **todas** as notas do prestador, na mesma transação, com a linha do perfil travada (`select … for update`) | A busca ordena por esses campos em SQL; recalcular do zero não acumula erro e não conta duas vezes uma edição; o lock serializa avaliações simultâneas |
| Arredondamento | Média gravada com duas casas; exibida com uma casa e vírgula ("4,7") | Evita dízimas no banco; uma casa basta na tela |
| Identificação do avaliador | Primeiro nome e inicial do último sobrenome ("Ana S."); nome vazio vira "Cliente" | Dá credibilidade sem expor o nome completo |
| Lista no perfil | As 20 avaliações mais recentes por `updated_at` | Sem paginação nesta fase |
| Atualizar a tela | `refresh()` de `next/cache` na action de avaliação e na de contato (quando há sessão) | O botão "Avaliar prestador" aparece logo depois do contato e a nota nova aparece sem recarregar |
| Regras | Validação, cálculo e formatação em um módulo puro, `src/lib/reputation.ts`, usado pelo dialog, pela action e pelos testes | Mesma decisão das fases anteriores: uma fonte para regras e mensagens, testável com `node:test` |
| Rota | Sem rota nova. A action `submitReview` fica em `src/app/prestador/[id]/actions.ts`, junto das de contato, e lê a sessão com `getSession()` (devolve erro em vez de redirecionar) | A página é pública; o proxy não entra |

## Ordem e commits

Uma branch (`fase-5-avaliacao`), commits atômicos por mudança coesa:

1. `feat(review): add review table` — T5.1
2. `chore(ui): add shadcn dialog component`
3. `feat(review): add review validation and reputation calculation`
4. `feat(review): add submitReview action that recalculates reputation` — T5.3
5. `feat(review): query reviews, review eligibility and profile reputation`
6. `feat(review): add review dialog with RatingStars` — T5.2
7. `feat(review): add reviews section and reputation summary components`
8. `feat(review): show reputation and reviews on public provider profile` — T5.4
9. `refactor(search): format card rating with formatRating`
10. `fix(a11y): read star rating with decimal comma`
11. `test(review): cover reputation calculation and review validation` — T5.5
12. `docs(design): showcase reputation summary and reviews section`
13. `docs(review): add review and reputation test script with execution log` — T5.5
14. `docs(roadmap): mark phase 5 tasks as done`
15. `docs: document review flow and reputation in CLAUDE.md`

Antes de cada commit: `pnpm typecheck` e `pnpm lint`. Depois da T5.1, `pnpm db:push`.

---

## T5.1 — Tabela `review` (AT18)

### Arquivos

| Arquivo | Ação |
|---|---|
| `src/db/schema.ts` | tabela `review`, relações e import de `check`/`sql` |

### Tabela

| Coluna | Tipo | Regra |
|---|---|---|
| `id` | `text` | PK, `crypto.randomUUID()` |
| `provider_id` | `text` | FK `provider_profile.id`, `on delete cascade` |
| `user_id` | `text` | FK `user.id`, `on delete cascade` (o cliente) |
| `rating` | `integer` | não nulo; `CHECK (rating between 1 and 5)` (`review_rating_check`) |
| `comment` | `text` | nulo |
| `created_at` | `timestamp` | `default now()` |
| `updated_at` | `timestamp` | `default now()`, `$onUpdate` |

Índices:

- `review_provider_user_uidx` único em (`provider_id`, `user_id`): uma avaliação por cliente e prestador.
- `review_provider_updated_idx` em (`provider_id`, `updated_at`): lista do perfil.
- `review_user_idx` em `user_id`.

### Relações

`review` → `provider` e `user`; `providerProfile.reviews` e `user.reviews`.

### Aceite

- `pnpm db:push` cria a tabela, os índices e o `CHECK`.
- Inserir nota 9 direto no banco falha com `review_rating_check`.
- Inserir duas linhas para o mesmo (prestador, cliente) falha pelo índice único.

---

## T5.2 — Dialog de avaliação com `RatingStars` (AT18)

### Arquivos

| Arquivo | Ação |
|---|---|
| `src/components/ui/dialog.tsx` | novo (`pnpm dlx shadcn@latest add dialog`); rótulos "Close" trocados por "Fechar" |
| `src/lib/reputation.ts` | novo (puro) |
| `src/app/prestador/[id]/actions.ts` | `submitReview`; `refresh()` na action de contato |
| `src/lib/provider-queries.ts` | `listProviderReviews`, `getReviewEligibility` |
| `src/components/review-dialog.tsx` | novo (client) |
| `src/components/provider-reviews.tsx` | novo (server): `ReputationSummary`, `ProviderReviews` |
| `src/app/design/page.tsx` | vitrine |

### `src/lib/reputation.ts`

- `REVIEW_LIMITS = { commentMax: 500 }`.
- `REVIEW_MESSAGES`: `rating` → "Escolha uma nota de 1 a 5 estrelas."; `commentMax` → "O comentário pode ter até 500 caracteres.".
- `parseReview({ rating, comment })` → `{ ok: true, data: { rating, comment } }` ou `{ ok: false, fieldErrors }`. Aceita entrada de qualquer tipo sem lançar: nota que não é inteiro de 1 a 5 (inclusive string `"5"`, `4.5`, `NaN`) gera erro de campo.
- `computeReputation(ratings)` → `{ ratingAverage, ratingCount }` (ver T5.3).
- `hasReputation(r)`: verdadeiro só com média não nula e contagem > 0.
- `formatRating(4.67)` → `"4,7"`; `formatReviewCount(n)` → "1 avaliação" / "n avaliações"; `reviewerName(nome)` → "Ana S.".

### Consultas

- `listProviderReviews(providerId)`: junta `review` com `user` (só `name`), ordena por `updated_at desc`, limite 20 (`PUBLIC_REVIEWS_LIMIT`), devolve `reviewer` já abreviado.
- `getReviewEligibility(providerId, userId)`: em paralelo, se existe `contact_event` do usuário com o prestador e a avaliação dele (`rating`, `comment`) se houver.

### Action `submitReview(providerId, input)`

Devolve `{ ok: true, created }` ou `{ ok: false, fieldErrors?, formError? }`.

1. `providerId` precisa ser string de 1 a 128 caracteres; senão "Este perfil não está disponível.".
2. Sem sessão: "Entre na sua conta para avaliar.".
3. `parseReview`; erro → `fieldErrors`.
4. Transação:
   1. Lê o perfil com `for update`. Não existe → "Este perfil não está disponível."; dono → "Você não pode avaliar o próprio perfil.".
   2. Sem `contact_event` do usuário → "Entre em contato com o prestador pelo ServiAqui antes de avaliar.".
   3. Atualiza a avaliação existente ou insere uma nova.
   4. Recalcula a reputação (T5.3).
5. `refresh()` e retorno. Recusas usam uma exceção própria (`ReviewRefused`) para desfazer a transação e virar `formError`; outros erros são logados e viram "Não foi possível salvar sua avaliação agora. Tente novamente.".

### Seção e dialog

`ProviderReviews` recebe um `viewer`:

| Quem vê | O que aparece |
|---|---|
| Deslogado (`anonymous`) | Botão "Entrar para avaliar" → `/sign-in?redirectTo=%2Fprestador%2F{id}` e a nota "Só quem entrou em contato pelo ServiAqui, logado, pode avaliar." |
| Dono (`owner`) | Nada |
| Cliente sem contato e sem avaliação | "Entre em contato pelo WhatsApp ou telefone para poder avaliar este prestador." |
| Cliente com contato (ou já com avaliação) | `ReviewDialog`: "Avaliar prestador" ou "Editar sua avaliação" |

`ReviewDialog`:

- Título "Avaliar {nome}" e a explicação de que a avaliação aparece com primeiro nome e inicial.
- `Field as="fieldset"` "Nota" com `RatingStars` grande e o rótulo da nota ao lado (Ruim, Regular, Bom, Muito bom, Excelente; "Sem nota" antes de escolher).
- `Field` "Comentário" com `Textarea`, contador "n/500 caracteres. Opcional." e placeholder com exemplos.
- Valida com `parseReview` antes de enviar; erro de nota não faz request.
- Ao abrir, carrega a avaliação existente; ao salvar, toast "Avaliação publicada." ou "Avaliação atualizada." e fecha. Não fecha enquanto salva.

### Aceite

- Os quatro estados da tabela acima aparecem para cada tipo de visitante.
- Depois de clicar em "Ligar" (logado), o botão "Avaliar prestador" aparece sem recarregar.
- Publicar sem nota mostra o erro na nota e não faz request.
- Publicar e editar mostram os toasts e atualizam a lista e o resumo.
- Chamar a action sem contato, como dono ou com nota inválida é recusado e não grava nada.

---

## T5.3 — Recalcular média e contagem no perfil (AT19)

### Arquivos

| Arquivo | Ação |
|---|---|
| `src/lib/reputation.ts` | `computeReputation` |
| `src/app/prestador/[id]/actions.ts` | recálculo dentro da transação de `submitReview` |

### Cálculo

`computeReputation(ratings)`:

- Considera só inteiros de 1 a 5 (defensivo; o `CHECK` já garante).
- Sem notas → `{ ratingAverage: null, ratingCount: 0 }`.
- Com notas → média aritmética arredondada para duas casas e a quantidade.

Na action, depois de gravar a avaliação, lê todas as notas do prestador e grava `computeReputation(notas)` em `provider_profile`, ainda dentro da transação e com a linha do perfil travada. Assim:

- editar uma avaliação substitui a nota antiga em vez de somar outra;
- duas avaliações simultâneas para o mesmo prestador são serializadas pelo lock;
- a busca (que ordena por `rating_average`/`rating_count` em SQL) passa a usar a nota real sem mudança de código.

### Aceite

- Notas 4 → média 4,0 e 1 avaliação; editar para 2 → 2,0 e 1 avaliação; segundo cliente com 5 → 3,5 e 2 avaliações.
- `rating_average` e `rating_count` no banco batem com a tela.

---

## T5.4 — Exibir reputação no perfil e na busca (AT19)

### Arquivos

| Arquivo | Ação |
|---|---|
| `src/lib/provider-queries.ts` | `getPublicProviderProfile` passa a selecionar `ratingAverage` e `ratingCount` |
| `src/app/prestador/[id]/page.tsx` | `ReputationSummary` no cabeçalho; seção `ProviderReviews` depois de "Bairros atendidos" |
| `src/components/provider-card.tsx` | nota formatada com `formatRating` |
| `src/components/rating-stars.tsx` | `aria-label` "Nota 4,8 de 5" (vírgula) |

### Exibição

- `ReputationSummary`: com reputação, estrelas + média em destaque + "· n avaliações"; sem reputação, `Badge` "Novo no ServiAqui". Usado no cabeçalho do perfil (estrelas pequenas) e no topo da seção "Avaliações".
- Lista: cada avaliação num cartão com nome abreviado, data (`dd de mmm. de aaaa`), estrelas e comentário em `whitespace-pre-line`, renderizado como texto. Sem avaliações: "Este prestador ainda não recebeu avaliações.".
- Busca: o card continua no formato compacto "4,8 (12)"; prestador sem nota continua com "Novo no ServiAqui".
- A página nunca seleciona `phone`.

### Aceite

- O perfil avaliado mostra "3,5 · 2 avaliações" no cabeçalho e na seção.
- O card da busca do mesmo prestador mostra "3,5 (2)".
- Comentário com HTML aparece literal.

---

## T5.5 — Teste do cálculo de reputação (AT20)

### Arquivos

| Arquivo | Ação |
|---|---|
| `src/lib/reputation.test.ts` | novo |
| `package.json` | arquivo incluído no script `test` |
| `docs/testes/avaliacao.md` | novo roteiro (CT-122 a CT-133), com registro de execução |

### Testes unitários

Com `node:test` e `node:assert/strict`:

- `computeReputation`: sem notas; uma nota; média de várias; arredondamento para duas casas (5, 5, 4 → 4,67); extremos; notas inválidas ignoradas; edição recalculando sem contar duas vezes; ordem irrelevante; integração com `adjustedRating` (50 notas 5 e 10 notas 4 → 4,83 e nota ajustada ≈ 4,77).
- `hasReputation`: combinações de média nula e contagem.
- `parseReview`: nota válida com comentário aparado; comentário vazio ou ausente → `null`; notas inválidas (`undefined`, 0, 6, 4,5, `"5"`, `NaN`); limite de 500 caracteres; `\r\n`.
- `formatRating`, `formatReviewCount`, `reviewerName`.

### Roteiro manual

`docs/testes/avaliacao.md`, no formato dos outros roteiros, com as regras resumidas, pré-requisitos (prestador de demonstração Eletro Mooca, duas contas de cliente) e os casos:

| ID | Cenário |
|---|---|
| CT-122 | Deslogado: estado vazio, "Novo no ServiAqui" e "Entrar para avaliar" com `redirectTo` |
| CT-123 | Logado sem contato: aviso, sem botão |
| CT-124 | Depois do contato, o botão aparece sem recarregar |
| CT-125 | Publicar sem nota: erro, nenhuma request |
| CT-126 | Publicar 4 estrelas com comentário: toast, lista, "4,0 · 1 avaliação", botão vira "Editar" |
| CT-127 | Editar para 2: "2,0 · 1 avaliação", uma linha só no banco |
| CT-128 | Segundo cliente com 5: "3,5 · 2 avaliações"; banco confere |
| CT-129 | Card da busca com "3,5 (2)" |
| CT-130 | Dono não vê botão nem aviso |
| CT-131 | `CHECK` do banco recusa nota 9 |
| CT-132 | Dialog utilizável em 360 px |
| CT-133 | Telefone fora das respostas da página e da action |

### Aceite

- `pnpm test` passa.
- O roteiro foi executado, com o registro preenchido.

Situação na entrega: 111 testes passando; `pnpm typecheck`, `pnpm lint` e `pnpm build` sem erros; CT-122 a CT-129, CT-131 e CT-132 executados com Playwright contra `pnpm dev` + Postgres. CT-130, CT-133 e a navegação só por teclado ainda pedem passada manual.

---

## Pontos conhecidos

- Rodar `pnpm db:seed:demo` de novo sobrescreve `rating_average`/`rating_count` dos prestadores de demonstração, mesmo com avaliações reais.
- Os prestadores de demonstração têm nota gravada sem linhas em `review`: o perfil mostra, por exemplo, "4,8 · 50 avaliações" com a lista vazia. Avaliar um deles troca essa nota pela calculada.
- Apagar um usuário direto no banco remove as avaliações dele (cascade), mas não recalcula a reputação dos prestadores avaliados. O app não tem exclusão de conta hoje.
- Salvar uma avaliação atualiza `updated_at` do perfil do prestador (`$onUpdate`).
- A trava de contato é fraca: clicar em "Ligar" já libera a avaliação, e o cadastro não confirma e-mail. Resolver exige confirmação do serviço ou verificação de e-mail.

## Fora do escopo

- Resposta do prestador a uma avaliação e denúncia/moderação de comentários.
- Excluir a própria avaliação.
- Paginação ou filtro da lista de avaliações (só as 20 mais recentes).
- Avaliação por serviço (a nota é do prestador, não de cada categoria).
- Fotos nas avaliações.
- Prazo para avaliar depois do contato e confirmação de que o serviço foi feito.
- Reputação no `/dashboard` do prestador.
