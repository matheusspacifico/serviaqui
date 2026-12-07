# Checklist de conformidade com a LGPD (T6.5 / AT33)

Levantamento do tratamento de dados pessoais do ServiAqui frente à Lei 13.709/2018, com o que está atendido, o que está parcial e o que falta. É um projeto acadêmico: este checklist registra o estado real, não substitui avaliação jurídica.

Conferido em 07/12/2026, no commit da Fase 6.

## Dados pessoais tratados

| Dado | Titular | Finalidade | Base legal provável (art. 7º) | Onde fica |
|---|---|---|---|---|
| Nome, e-mail | Todo usuário | Conta e login | Execução de contrato (V) | `user` |
| Senha | Todo usuário | Login | Execução de contrato (V) | `account.password`, só o hash scrypt |
| IP e user agent | Todo usuário | Registro da sessão | Legítimo interesse (IX), segurança | `session`, IP cifrado, 90 dias |
| Nome de exibição, serviços, cidade, bairros, valor, descrição | Prestador | Divulgar o serviço | Execução de contrato (V) | `provider_profile` e tabelas filhas; públicos |
| Telefone | Prestador | Contato do cliente | Execução de contrato (V) | `provider_profile.phone`, cifrado |
| Evento de contato (quem, com quem, canal, quando) | Cliente e prestador | Liberar a avaliação | Legítimo interesse (IX) | `contact_event` |
| Avaliação (nota, comentário, primeiro nome e inicial) | Cliente | Reputação do prestador | Execução de contrato (V) | `review`; pública |
| Localização do cliente | Cliente | Ordenar a busca por distância | Consentimento (I), dado pela permissão do navegador | Não é armazenada |

Não há dado pessoal sensível (art. 5º, II) nem tratamento voltado a crianças e adolescentes.

## Checklist

Legenda: ✅ atendido · 🟡 parcial · ❌ não atendido.

### Princípios (art. 6º)

| Item | Estado | Evidência / o que falta |
|---|---|---|
| Finalidade e adequação: cada dado tem uso definido | ✅ | Tabela acima |
| Necessidade: coleta mínima | ✅ | Cadastro pede só nome, e-mail e senha; perfil tem 5 campos obrigatórios; sem CPF, endereço ou data de nascimento |
| Localização do cliente não é guardada | ✅ | Coordenadas arredondadas no navegador, enviadas só no corpo da request, fora de URL, banco e logs (`logging.serverFunctions: false`) |
| Transparência: política de privacidade publicada | ❌ | Não existe página de política nem aviso no cadastro |
| Qualidade: titular corrige os próprios dados | 🟡 | Prestador edita o perfil; cliente edita a avaliação. Não há tela para trocar nome ou e-mail da conta |
| Segurança (ver seção abaixo) | ✅ | |
| Prevenção e responsabilização | 🟡 | Este checklist e os documentos de segurança; sem registro formal de operações (art. 37) |

### Direitos do titular (art. 18)

| Item | Estado | Evidência / o que falta |
|---|---|---|
| Confirmação e acesso aos dados | 🟡 | O usuário vê o próprio perfil e a própria avaliação; não há exportação dos dados |
| Correção | 🟡 | Ver "Qualidade" |
| Eliminação (excluir a conta) | ❌ | Não há tela nem action. O banco está pronto: apagar `user` remove em cascata sessão, conta, perfil, áreas, serviços e avaliações, e desvincula os eventos de contato (`on delete set null`) |
| Portabilidade | ❌ | Sem exportação |
| Revogação do consentimento de localização | ✅ | Pela permissão do navegador; a busca por bairro funciona sem localização |
| Canal de atendimento ao titular | ❌ | Sem contato publicado |

### Segurança (art. 46)

| Item | Estado | Evidência |
|---|---|---|
| Tráfego cifrado | ✅ | TLS 1.2/1.3 e HSTS no nginx — [`seguranca-dados.md`](seguranca-dados.md) |
| Senhas com hash | ✅ | scrypt — [`seguranca-senhas.md`](seguranca-senhas.md) |
| Dados sensíveis cifrados em repouso | ✅ | Telefone e IP com AES-256-GCM |
| Telefone fora das páginas públicas | ✅ | Só sai na resposta do clique em contato, que é registrado |
| Controle de acesso | ✅ | `requireSession` nas rotas e actions logadas; o dono do perfil é sempre o usuário da sessão |
| Proteção contra CSRF e origem não confiável | ✅ | Better Auth com `AUTH_ALLOWED_HOSTS`; server actions do Next conferem a origem |
| Segredos fora do repositório | ✅ | `.env*` no `.gitignore`; `pnpm prod:init` gera valores aleatórios |
| Logs sem dado pessoal desnecessário | 🟡 | nginx trunca o IP e não grava query string; argumentos das actions não são logados. **Exceção:** o link de redefinição de senha é logado com o e-mail, porque ainda não há provedor de e-mail |
| Limite de tentativas de login | 🟡 | Padrão do Better Auth em produção (por IP); não foi testado nesta fase |
| Backup e recuperação | ❌ | Sem backup do banco |

### Retenção e término (arts. 15 e 16)

| Item | Estado | Evidência / o que falta |
|---|---|---|
| Localização anonimizada em 90 dias | ✅ | Serviço `retention` (produção local) ou cron diário (nuvem) — [`seguranca-dados.md`](seguranca-dados.md) |
| Sessões expiradas apagadas | ✅ | Mesmo serviço |
| Prazo para os demais dados | ❌ | Conta, perfil, eventos de contato e avaliações ficam por tempo indeterminado; contas inativas não são removidas |

### Compartilhamento e operadores (arts. 26, 33 e 39)

| Item | Estado | Evidência |
|---|---|---|
| OpenStreetMap / Overpass | ✅ | Recebe só o código IBGE do município; nenhum dado de pessoa |
| WhatsApp | ✅ | O app só monta o link `wa.me`; quem abre a conversa é o cliente, no aparelho dele |
| Cloudflare (túnel) | 🟡 | Quando o túnel está ligado, todo o tráfego passa pela Cloudflare (EUA): é transferência internacional e ela atua como operadora. Não há contrato nem aviso ao usuário |
| Vercel e Neon (deploy em nuvem) | 🟡 | No deploy em nuvem ([`deploy-nuvem.md`](deploy-nuvem.md)) o app roda na Vercel e o banco fica no Neon, hoje ambos na Virgínia, EUA (`iad1` e `aws-us-east-1`): é transferência internacional. São empresas dos EUA atuando como operadoras, nos termos padrão de cada uma; não há aviso ao usuário |
| Fontes do Google (Geist, Bricolage) | ✅ | `next/font` baixa no build e serve do próprio app; o navegador não contata o Google |

### Governança (arts. 37, 41 e 48)

| Item | Estado | O que falta |
|---|---|---|
| Encarregado (DPO) indicado | ❌ | Ninguém indicado nem contato publicado |
| Registro das operações de tratamento | 🟡 | Este documento serve de inventário inicial |
| Plano de resposta a incidentes e comunicação à ANPD | ❌ | Não existe |
| Relatório de impacto (RIPD) | ❌ | Não foi feito; o risco é baixo pelo volume e pelo tipo de dado |

## O que falta para dizer "conforme"

Em ordem de prioridade:

1. Política de privacidade e aviso no cadastro (transparência).
2. Excluir a conta e exportar os próprios dados (direitos do titular).
3. Canal de contato e encarregado.
4. Provedor de e-mail, para tirar o link de redefinição do log.
5. Prazo de retenção para contas inativas e eventos de contato.
6. Backup cifrado do banco e plano de resposta a incidentes.
7. Avisar sobre a Cloudflare, se o túnel for usado além da apresentação.
