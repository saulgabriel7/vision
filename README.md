<div align="center">
  <img src="public/icon.svg" alt="Vision Logo" width="60" height="60" />

  <h1>Vision</h1>

  <p><strong>Veja o ano. Construa o ritmo.</strong></p>

  <p>
    Vision Board pessoal e financeiro — um PWA editorial para iPhone, iPad e Mac que reúne metas financeiras, hábitos/contadores, marcos com checklist e aquisições, integrados a fluxo de caixa mensal, projeção anual, capas geradas por IA e servidor MCP remoto.
  </p>

  <p>
    <code>React 19</code> · <code>TypeScript 5.8</code> · <code>Tailwind CSS v4</code> · <code>Vite 6</code> · <code>Supabase</code> · <code>Cloudflare Workers AI</code> · <code>MCP</code> · <code>PWA</code>
  </p>
</div>

<br />

<p align="center">
  <img src="docs/screenshots/board-light.jpg" alt="Vision Board — Light Editorial" width="100%" />
</p>

---

## Visão Geral

O **Vision** substitui planilhas frias por um planejador editorial vivo, feito para acompanhar **qualquer ano** sem datas fixas ou saldos presumidos. Todo valor financeiro é armazenado em centavos inteiros (`int8`), e metas que não envolvem dinheiro permanecem **estritamente isoladas** dos cálculos em `R$`, do fluxo de caixa e das projeções mensais.

### Modos de Acompanhamento

| Tipo (`goal_type`) | Uso | Progresso | Ação rápida |
| :--- | :--- | :--- | :--- |
| **`financeiro`** (com valor) | Reserva, patrimônio, viagens, educação, aquisições com preço | `current_amount_cents / target_amount_cents` | `+ Aportar` |
| **`financeiro`** (`target = 0` / `wishlist`) | Aquisições sem preço definido | `0%` pendente · `100%` adquirida (`completed_at`) | `Marcar adquirida` |
| **`contador`** | Hábitos e metas acumulativas (corridas, livros, treinos, aulas) | `min(100, current_count / target_count)` | `+1` |
| **`marco`** | Conquistas binárias ou por sub-etapas (`checklist_items`) | `concluídas / total` (ou `0%/100%` binário) | `Concluir` / `Concluída` |

### Categorias Suportadas
`viagem` · `reserva` · `patrimonio` · `moradia` · `educacao` · `mobilidade` · `experiencia` · `saude` · `espiritualidade` · `negocios` · `wishlist` · `outro`

---

## Arquitetura da Aplicação

```mermaid
flowchart LR
  User["iPhone · iPad · Mac (PWA)"] --> UI["React 19 + Motion + Tailwind v4"]
  UI --> SB["Supabase (Auth · Postgres · RLS · Realtime · Storage)"]
  UI --> CoverAPI["POST /api/generate-cover (Vercel)"]
  CoverAPI --> CF["Cloudflare Workers AI (LLM + FLUX.2 Klein 9B)"]
  CoverAPI -. "valida JWT" .-> SB
  Agent["Cliente / Agente MCP"] --> McpAPI["POST /api/mcp (Streamable HTTP)"]
  McpAPI --> SB
```

### Princípios de Produto e UX
- **Entrada editorial contínua:** `HorizonBackdrop` (fundo ambiente em `<canvas>` com a geometria do `BrandMark`, grade `72px × 72px` e parallax sutil) permanece montado fora do gate de autenticação, conduzindo suavemente os estados `login → sunrise → app` (`SunriseTransition` apenas em login interativo, nunca em F5; respeita `prefers-reduced-motion`).
- **Aritmética exata em centavos:** todos os valores monetários usam inteiros (`int8`), formatados em `pt-BR` com `tabular-nums`.
- **Isolamento financeiro rigoroso:** `SynthesisStrip`, `Caixa` (`TransactionForm` e `DistributeModal`), `Ritmo` e `get_month_summary` (MCP) somam `R$` apenas de metas `financeiro` com valor alvo positivo. A RPC `create_transaction_atomic` também bloqueia no banco qualquer tentativa de vincular `aporte_meta` a metas não financeiras ou sem preço.
- **Horizonte dinâmico multi-ano:** nenhum ano é fixado no código — o app acompanha o calendário real e oferece seletores `< ano >` em `Caixa` e `Ritmo` (além de navegação contínua `Dez ↔ Jan`).
- **Zero diálogos nativos:** confirmações inline (`InlineConfirm`), notificações (`ToastProvider`) e `DatePicker` editorial em portal.
- **Privacidade sob demanda:** o **Modo Privacidade** (`Shift + P`) desfoca suavemente apenas valores em `R$` (`.privacy-value`).
- **Navegação adaptativa nativa (PWA):** header `fixed` rente ao topo com compensação de `safe-area` (estável no iPadOS standalone), pill nav centralizada no desktop (`>= 1024px`) e cápsula Liquid Glass flutuante com busca integrada no mobile/tablet (`< 1024px`). Ao sair da conta, a navegação retorna automaticamente para o `Board`.

---

## Capturas de Tela

### Dark Nature — Ritmo Anual
Projeção mês a mês de janeiro a dezembro do ano selecionado, capacidade de aporte mensal e acompanhamento de marcos.

<p align="center">
  <img src="docs/screenshots/ritmo-dark.jpg" alt="Ritmo — Dark Nature" width="100%" />
</p>

### Experiência Mobile PWA (Light Editorial & Dark Nature)
Layout responsivo adaptado para iPhone e iPad com barra flutuante translúcida, suporte a `safe-area` e alternância de tema via View Transitions API.

<p align="center">
  <img src="docs/screenshots/mobile-pwa.jpg" alt="Vision Mobile PWA — Light Editorial e Dark Nature" width="100%" />
</p>

---

## Funcionalidades por Módulo

| Módulo | Descrição |
| :--- | :--- |
| **Login & Sunrise** | Tela editorial em 2 colunas sobre `HorizonBackdrop` translúcido (`login`), seguida da transição breve `SunriseTransition` (*"Seu ano, em foco."*) apenas no login real enquanto o `DataProvider` pré-carrega os dados. |
| **Board** | **Board Protagonista**: `SynthesisStrip` compacta de 1 linha (expansível em `Detalhes`, persistida em `vision:synthesis-expanded`), destaque **Em foco agora** (até 3 metas de prioridade alta em aberto), filtros (`Todos`, `Financeiro`, `Vida & Hábitos`, `Wishlist`), **Modo Imersão** (`Shift + I`, persistido em `vision:immersion`) e `GoalCard` adaptativo ao tipo de meta. |
| **GoalDrawer** | Criação guiada em **2 passos** (*Objetivo e formato* com grade 2×2 → *Capa e propósito* com IA/upload) e edição completa (`mode === 'edit'`) com marcos 25/50/75/100%, simulador mensal, histórico de aportes, controles `-1`/`+1` e editor de sub-etapas (`checklist_items`). |
| **Memória de Conquista** | `MilestoneMemoryModal` exibido exclusivamente na transição incompleta → concluída (aporte que fecha 100%, contador atingindo a meta, marco concluído ou aquisição sem preço), permitindo anexar uma reflexão editorial ao campo `why` sem alterar a capa. |
| **Caixa & Check-in Mensal** | Fluxo mensal de qualquer ano (`entrada`, `saida_fixa`, `saida_variavel`, `aporte_meta`), replicação até dezembro do ano do lançamento, `DistributeModal` e ritual guiado **Check-in Mensal** em 3 passos (`MonthlyCheckinModal`: retrato do mês → direcionar sobra/revisar prioridades → nota de fechamento persistida em `vision:checkin:{YYYY-MM}`). |
| **Ritmo** | Linha do tempo anual (`Jan — Dez`) com seletor `< ano >` projetando fechamento apenas de metas financeiras com valor alvo, destacando o mês atual quando aplicável e alertando quando o ritmo necessário supera a média disponível no Caixa. |
| **Sync & Backup** | Status do Supabase Realtime, sincronização manual, encerramento de sessão (retornando ao `Board`) e exportação/compartilhamento de backup JSON (`vision-snapshot.json`). |
| **Capas com IA** | Geração automática de capas `4:3` via **Cloudflare Workers AI** (`/api/generate-cover`): enriquece o título/motivação em português para um prompt fotográfico em inglês (LLM) e gera a imagem (padrão `@cf/black-forest-labs/flux-2-klein-9b`), comprimida no client para WebP `4:3` antes do upload privado no bucket `goal-covers`. |
| **Command Palette** | `⌘K` / `Ctrl+K` para navegar entre abas, criar metas, alternar tema/privacidade e abrir qualquer meta (ações de aporte rápido aparecem apenas para metas financeiras com valor). |

---

## Design System & Identidade Visual

A interface alterna entre **Light Editorial** (padrão) e **Dark Nature** usando `document.startViewTransition` para crossfade suave. Todos os tokens e diretrizes estão documentados em [`DESIGN.md`](DESIGN.md).

### Paleta de Tokens

| Token | Light Editorial | Dark Nature | Uso |
| :--- | :--- | :--- | :--- |
| `--bg` | `#F6F3EC` | `#111412` | Fundo principal da aplicação |
| `--bg-subtle` | `#EDE8DD` | `#161A17` | Superfícies secundárias e trilhas |
| `--surface` | `#FCFBF7` | `#1B201D` | Cards e painéis |
| `--surface-elevated` | `#FFFFFF` | `#222824` | Modais, drawers e popovers |
| `--border` | `#DDD6C7` | `#2B332E` | Divisores e bordas hairline |
| `--text-hero` | `#171614` | `#F2EFE9` | Títulos e valores principais |
| `--text-muted` | `#6E6A61` | `#9CA39B` | Rótulos e metadados |
| `--accent` | `#1D4D3E` | `#5EA88A` | Ações primárias e progresso |
| `--milestone` | `#A87C3E` | `#D8B982` | Marcos intermediários e conquistas |
| `--danger` | `#B84233` | `#E06D5E` | Alertas e ações destrutivas |

### Tipografia
- **Display / Editorial:** `Instrument Serif`
- **Interface e leitura:** `Plus Jakarta Sans`
- **Dados, índices e valores:** `IBM Plex Mono` (`font-variant-numeric: tabular-nums`)

---

## Stack Tecnológica

- **Frontend:** React 19, TypeScript 5.8 (`strict: true`), Vite 6
- **Estilização & Movimento:** Tailwind CSS v4 (`@tailwindcss/vite`), Motion (`motion/react`), Lucide React
- **Backend & Tempo Real:** Supabase (`@supabase/supabase-js` — Auth, Postgres, Realtime e Storage privado)
- **Serverless / APIs (Vercel):** `@vercel/node`, `@modelcontextprotocol/sdk` (MCP Streamable HTTP), `zod` v4
- **Geração de Capas (IA):** Cloudflare Workers AI (REST API)
- **Runtime & Testes:** Bun (`bun test` cobrindo `src/` e `api/`)

---

## Estrutura do Projeto

```text
.
├── api/
│   ├── _lib/
│   │   ├── auth.ts                # Autenticação Bearer (timingSafeEqual) e cliente Supabase
│   │   ├── cloudflare.ts          # Enriquecimento de prompt, geração de capas e validação JWT
│   │   ├── cloudflare.test.ts     # Testes dos helpers e endpoint /api/generate-cover
│   │   ├── format.ts              # Conversão/formatação BRL <-> centavos
│   │   ├── mcp.test.ts            # Testes das 7 tools MCP e endpoint /api/mcp
│   │   └── tools.ts               # Tools MCP (suporte completo a metas multitipo)
│   ├── generate-cover.ts          # POST /api/generate-cover (Cloudflare Workers AI)
│   └── mcp.ts                     # POST /api/mcp (Servidor MCP Streamable HTTP)
├── docs/
│   └── screenshots/               # Capturas de tela do README
├── public/                        # Ícones SVG/PNG e manifest.webmanifest (PWA)
├── supabase/
│   ├── migrations/
│   │   └── 20261229_multitype_goals.sql  # Migração idempotente + reload do schema cache
│   └── schema.sql                 # Schema completo (tabelas, RLS, RPCs, Storage e Realtime)
├── src/
│   ├── components/
│   │   ├── board/                 # GoalCard, GoalDrawer (2 passos), SynthesisStrip, AporteModal, MilestoneMemoryModal, EmptyBoard
│   │   ├── caixa/                 # CashSummary, MonthSelector, TransactionForm, TransactionList, DistributeModal, MonthlyCheckinModal, monthlyCheckinStorage
│   │   ├── ui/                    # DatePicker, Dialogs, GoalCover, InlineConfirm, Money, MoneyInput, MonthYearSelect, PaceBadge, PageHeader, ProgressBar
│   │   ├── AppContext.tsx         # Tema, privacidade, Command Palette, aba ativa e ações do Board
│   │   ├── AppShell.tsx           # Header fixo + Desktop Pill Nav + Mobile Liquid Glass Tab Bar
│   │   ├── AuthContext.tsx        # Sessão Supabase Auth (single-user)
│   │   ├── BrandMark.tsx          # Marca SVG Horizon
│   │   ├── CommandPalette.tsx     # Paleta de comandos ⌘K
│   │   ├── DataContext.tsx        # CRUD otimista, Realtime, ações de contador/marco/checklist e capas IA
│   │   ├── HorizonBackdrop.tsx    # Canvas contínuo ambiente (login / sunrise / app)
│   │   ├── SunriseTransition.tsx  # Saudação editorial pós-login
│   │   └── Toast.tsx              # Notificações transitórias
│   ├── db/                        # IndexedDB local, compressão 4:3 WebP, snapshot/merge e testes
│   ├── hooks/                     # useDialogBehavior, useImageUrl, useMediaQuery
│   ├── lib/                       # Cliente Supabase
│   ├── pages/                     # BoardPage, CaixaPage, RitmoPage, SyncPage, LoginPage
│   ├── services/                  # goalsService, transactionsService, storageService, realtimeService, coverGenerationService, mappers
│   ├── types/                     # models.ts (domínio) e supabase.ts (tabelas/RPCs)
│   ├── utils/                     # finance.ts (+ finance.test.ts), dates.ts, labels.ts, goals.ts, ids.ts, theme.ts
│   ├── App.tsx
│   ├── index.css                  # Design tokens, safe areas, glassmorphism e privacidade
│   └── main.tsx
├── .env.example
├── DESIGN.md
├── index.html
├── package.json
├── tsconfig.json
└── vite.config.ts
```

---

## Endpoints Serverless (`api/`)

### `POST /api/generate-cover`
- Protegido pelo JWT de sessão do usuário (`Authorization: Bearer <access_token>`), validado sem `service_role`.
- Traduz/enriquece título, categoria e motivação em inglês via LLM da Cloudflare (`@cf/meta/llama-3.1-8b-instruct-fast` por padrão, com fallback estático) e gera imagem `1024×768` (`4:3`) com `@cf/black-forest-labs/flux-2-klein-9b` (suporta também `flux-1-schnell`, `lucid-origin` e modelos SDXL).

### `POST /api/mcp`
- Servidor MCP remoto sobre **Streamable HTTP**, autenticado por `Authorization: Bearer <MCP_API_TOKEN>` (comparação em tempo constante via `timingSafeEqual`).
- Expõe **7 tools** com schemas Zod v4 e compatibilidade retroativa:
  1. `list_goals` — retorna todos os campos incluindo `goal_type`, `target_count`, `current_count`, `unit_label`, `completed_at`, `checklist_items`, `progress_percent` e `is_completed`.
  2. `create_goal` — `goal_type` opcional (default `'financeiro'`), `target_amount_brl` opcional (default `0`; zerado em metas não financeiras), além de campos de contador e checklist.
  3. `update_goal` — atualiza qualquer campo e preenche `completed_at` automaticamente quando um contador atinge `target_count` ou todas as etapas de um marco são concluídas.
  4. `add_transaction` — executa exclusivamente a RPC `create_transaction_atomic`.
  5. `list_transactions` — filtros opcionais por mês, tipo e meta.
  6. `delete_transaction` — executa exclusivamente a RPC `delete_transaction_atomic`.
  7. `get_month_summary` — fluxo de caixa mensal + resumo consolidado com contagem correta de metas concluídas e totais em `R$` isolados às metas financeiras com valor.

---

## Segurança & Privacidade

- **Row Level Security (RLS):** ativado em `public.vision_goals` e `public.financial_transactions`, restringindo todas as operações a `auth.uid() = user_id`.
- **Operações Atômicas (`security invoker`):** `create_transaction_atomic` e `delete_transaction_atomic` respeitam o RLS do usuário autenticado e bloqueiam aportes vinculados a metas não financeiras ou com `target_amount_cents <= 0`.
- **Storage Privado:** bucket `goal-covers` limitado a **5 MB** (`image/webp`, `image/jpeg`, `image/png`), com acesso restrito à pasta do `user_id` e URLs assinadas temporárias.
- **Autenticação de Conta Única:** sem cadastro público na UI; o usuário pessoal é provisionado manualmente no Supabase Dashboard.
- **Segredos apenas no servidor:** `MCP_API_TOKEN`, `MCP_SUPABASE_*` e `CLOUDFLARE_*` nunca recebem prefixo `VITE_`.

---

## Como Rodar Localmente

### Pré-requisitos
- **Bun** instalado
- Um projeto no **Supabase**
- *(Opcional)* Conta na **Cloudflare** com API Token de Workers AI para geração de capas

### 1. Instalar dependências
```bash
git clone <url-do-repositorio>
cd vision
bun install
```

### 2. Configurar variáveis de ambiente
Copie `.env.example` para `.env.local` e preencha as variáveis necessárias:

```bash
cp .env.example .env.local
```

| Escopo | Variáveis |
| :--- | :--- |
| **Client (`VITE_*`)** | `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` |
| **Capas IA (server-only)** | `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_IMAGE_MODEL` *(opcional)* |
| **MCP Remoto (server-only)** | `MCP_API_TOKEN`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `MCP_SUPABASE_EMAIL`, `MCP_SUPABASE_PASSWORD` |

### 3. Configurar o banco no Supabase
- **Instalação nova:** execute o conteúdo completo de [`supabase/schema.sql`](supabase/schema.sql) no **SQL Editor**.
- **Banco já existente (upgrade para metas multitipo e wishlist):** execute [`supabase/migrations/20261229_multitype_goals.sql`](supabase/migrations/20261229_multitype_goals.sql) (idempotente; já executa `notify pgrst, 'reload schema';` ao final).
- Em **Authentication → Providers → Email**, mantenha e-mail/senha ativo e desative **Allow new users to sign up**.
- Em **Authentication → Users**, crie manualmente a sua conta pessoal.

### 4. Iniciar em desenvolvimento
```bash
bun run dev
```

*(Para testar endpoints serverless `/api/*` localmente com fidelidade à produção, utilize `vercel dev`.)*

### Scripts Disponíveis

| Comando | Descrição |
| :--- | :--- |
| `bun run dev` | Inicia o servidor de desenvolvimento Vite |
| `bun run typecheck` | Executa a checagem estrita de tipos em `src/` e `api/` (`tsc --noEmit`) |
| `bun test` | Roda as 4 suítes de testes (`finance`, `snapshot`, `mcp`, `cloudflare` — 38 testes) |
| `bun run build` | Valida tipos e gera o bundle de produção em `dist/` |
| `bun run preview` | Pré-visualiza localmente o build de produção |

---

## Deploy & Instalação como PWA

### Deploy na Vercel
1. Importe o repositório na Vercel.
2. Configure **Build Command** como `bun run build` e **Output Directory** como `dist`.
3. Configure as variáveis de ambiente listadas acima (client + server-only conforme os recursos ativados).

### Instalar no iPhone, iPad e Mac
- **iPhone / iPad (Safari):** abra a URL publicada, toque em **Compartilhar** e selecione **Adicionar à Tela de Início**.
- **Mac (Safari):** abra a URL publicada e acesse **Arquivo → Adicionar ao Dock**.

---

## Atalhos de Teclado

| Atalho | Ação |
| :--- | :--- |
| `⌘K` ou `Ctrl + K` | Abre a Command Palette (busca e ações rápidas) |
| `Shift + P` | Alterna o Modo Privacidade (desfoca valores em `R$`) |
| `Shift + I` | Alterna o Modo Imersão no Vision Board |
| `Esc` | Fecha drawers, modais, `DatePicker` e a Command Palette |

---

## Autor

Desenvolvido por **saulgabriel** — projeto pessoal privado (`v0.1.0`).
