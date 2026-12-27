<div align="center">
  <img src="public/icon.svg" alt="Vision Logo" width="60" height="60" />

  <h1>Vision</h1>

  <p><strong>Veja o ano. Construa o ritmo.</strong></p>

  <p>
    Vision Board Financeiro 2027 pessoal — um PWA editorial para iPhone, iPad e Mac que conecta metas visuais, fluxo de caixa mensal e projeção anual com sincronização em tempo real.
  </p>

  <p>
    <code>React 19</code> · <code>TypeScript 5.8</code> · <code>Tailwind CSS v4</code> · <code>Vite 6</code> · <code>Supabase</code> · <code>PWA</code>
  </p>
</div>

<br />

<p align="center">
  <img src="docs/screenshots/board-light.jpg" alt="Vision Board 2027 — Light Editorial" width="100%" />
</p>

---

## Visão Geral

O **Vision** substitui planilhas frias por um painel editorial focado em clareza financeira para o ciclo de **2027**. Cada meta nasce com imagem, valor-alvo, prazo e propósito — sem saldos fictícios ou presumidos: todo progresso vem diretamente de aportes reais registrados no caixa e sincronizados via Supabase.

### Princípios de Produto
- **Aritmética exata em centavos:** todos os valores monetários são armazenados como inteiros (`int8`), eliminando erros de ponto flutuante em somas e percentuais.
- **Zero diálogos nativos:** nenhuma ação depende de `alert`, `confirm`, `prompt` ou seletores nativos inconsistentes — incluindo confirmações inline e um `DatePicker` editorial próprio em `pt-BR`.
- **Privacidade sob demanda:** ative o **Modo Privacidade** (`Shift + P`) a qualquer momento para aplicar desfoque suave em todos os valores em `R$`.
- **Experiência nativa no ecossistema Apple:** navegação unificada com barra em pílula no desktop (`>= 1024px`) e barra flutuante estilo Liquid Glass com busca integrada no mobile e tablet (`< 1024px`).

---

## Capturas de Tela

### Dark Nature — Ritmo de 2027
Projeção mês a mês de janeiro a dezembro de 2027, capacidade de aporte mensal e acompanhamento de marcos intermediários.

<p align="center">
  <img src="docs/screenshots/ritmo-dark.jpg" alt="Ritmo de 2027 — Dark Nature" width="100%" />
</p>

### Experiência Mobile PWA (Light Editorial & Dark Nature)
Layout responsivo adaptado para iPhone e iPad com barra flutuante translúcida, suporte a `safe-area` e alternância de tema via View Transitions API.

<p align="center">
  <img src="docs/screenshots/mobile-pwa.jpg" alt="Vision Mobile PWA — Light Editorial e Dark Nature" width="100%" />
</p>

---

## Funcionalidades

| Módulo | Descrição |
| :--- | :--- |
| **Board** | Grid editorial responsivo (1, 2 ou 3 colunas) com faixa de síntese anual, upload de capas privadas, `GoalDrawer` com marcos (25%, 50%, 75%, 100%) e simulador de aporte mensal, além de `EmptyBoard` com 3 metas de demonstração opcionais. |
| **Caixa** | Controle mensal de janeiro a dezembro de 2027 para `entrada`, `saida_fixa`, `saida_variavel` e `aporte_meta`, formulário rápido com `DatePicker` editorial `pt-BR`, replicação mensal e `DistributeModal` para distribuir a sobra do mês entre metas. |
| **Ritmo** | Linha do tempo anual de 2027 com projeção de conclusão de cada meta, cálculo de ritmo sustentável e alerta automático quando o compromisso mensal supera a capacidade de caixa. |
| **Sync** | Painel de status do Supabase Realtime, sincronização manual, encerramento de sessão e exportação completa de backup em JSON. |
| **Produtividade** | `CommandPalette` (`⌘K` / `Ctrl+K`) para navegar, buscar metas e disparar ações rápidas, além de toasts não intrusivos e confirmações inline. |

---

## Design System & Identidade Visual

A interface alterna entre **Light Editorial** (padrão) e **Dark Nature** usando `document.startViewTransition` para transições suaves sem recarregamento.

### Paleta de Tokens

| Token | Light Editorial | Dark Nature | Uso |
| :--- | :--- | :--- | :--- |
| `--bg` | `#F6F3EC` | `#111412` | Fundo principal da aplicação |
| `--bg-subtle` | `#EDE8DD` | `#161A17` | Superfícies secundárias e trilhas |
| `--surface` | `#FCFBF7` | `#1B201D` | Cards e painéis |
| `--surface-elevated` | `#FFFFFF` | `#222824` | Modais, drawers e popovers |
| `--border` | `#DDD6C7` | `#2B332E` | Divisores e bordas sutis |
| `--text-hero` | `#171614` | `#F2EFE9` | Títulos e valores principais |
| `--text-muted` | `#6E6A61` | `#9CA39B` | Rótulos e metadados |
| `--accent` | `#1D4D3E` | `#5EA88A` | Ações primárias e progresso |
| `--milestone` | `#A87C3E` | `#D8B982` | Marcos intermediários |
| `--danger` | `#B84233` | `#E06D5E` | Alertas e exclusões |

### Tipografia
- **Títulos editoriais:** `Instrument Serif`
- **Interface e leitura:** `Plus Jakarta Sans`
- **Valores, datas e percentuais:** `IBM Plex Mono` com `font-variant-numeric: tabular-nums`

---

## Stack Tecnológica

- **Frontend:** React 19, TypeScript 5.8, Vite 6
- **Estilização & Movimento:** Tailwind CSS v4 (`@tailwindcss/vite`), Motion (`motion/react`), Lucide React
- **Backend & Tempo Real:** Supabase (`@supabase/supabase-js` — Auth, Postgres, Realtime e Storage privado)
- **Runtime & Testes:** Bun (`bun test` para a engine financeira em `src/utils/finance.test.ts`)

---

## Estrutura do Projeto

```text
.
├── docs/
│   └── screenshots/          # Capturas de tela utilizadas no README
├── public/
│   ├── favicon.svg           # Ícone Horizon para aba do navegador
│   ├── icon.svg              # Ícone principal do PWA
│   ├── icon-maskable.svg     # Ícone adaptável para iOS/Android
│   └── manifest.webmanifest  # Manifesto PWA (standalone)
├── supabase/
│   └── schema.sql            # Tabelas, triggers, RLS, RPCs atômicas e Storage
├── src/
│   ├── components/
│   │   ├── board/            # Cards de metas, GoalDrawer, AporteModal, EmptyBoard
│   │   ├── caixa/            # TransactionForm, lista mensal, DistributeModal
│   │   ├── ui/               # DatePicker editorial, InlineConfirm, estilos base
│   │   ├── AppContext.tsx    # Estado global de tema, rota e modo privacidade
│   │   ├── AppShell.tsx      # Navegação responsiva (Desktop Pill + Mobile Liquid Glass)
│   │   ├── AuthContext.tsx   # Sessão Supabase Auth
│   │   ├── BrandMark.tsx     # Marca SVG Horizon
│   │   ├── CommandPalette.tsx# Paleta de comandos ⌘K
│   │   ├── DataContext.tsx   # Sincronização e Realtime das metas e transações
│   │   └── Toast.tsx         # Sistema de notificações
│   ├── db/                   # Acesso e mapeamento de dados
│   ├── hooks/                # Hooks customizados
│   ├── lib/                  # Cliente Supabase e utilitários de infraestrutura
│   ├── pages/                # BoardPage, CaixaPage, RitmoPage, SyncPage, LoginPage
│   ├── services/             # Serviços de domínio e Storage
│   ├── types/                # Contratos TypeScript
│   ├── utils/                # Engine financeira (finance.ts) e testes unitários
│   ├── App.tsx
│   ├── index.css             # Design tokens, glassmorphism e regras base
│   └── main.tsx
├── .env.example              # Modelo de variáveis de ambiente
├── index.html
├── package.json
├── tsconfig.json
└── vite.config.ts
```

---

## Segurança & Privacidade

O banco de dados foi desenhado para uso **pessoal e isolado por usuário**:

- **Row Level Security (RLS):** ativado em `public.vision_goals` e `public.financial_transactions`, restringindo `SELECT`, `INSERT`, `UPDATE` e `DELETE` estritamente a `auth.uid() = user_id`.
- **Operações Atômicas (`security invoker`):** criação e exclusão de transações com impacto no saldo da meta passam pelas RPCs `create_transaction_atomic` e `delete_transaction_atomic`, preservando o contexto RLS do usuário autenticado.
- **Storage Privado:** o bucket `goal-covers` é privado, limitado a **5 MB** (`image/webp`, `image/jpeg`, `image/png`), com políticas restritas à pasta do próprio `user_id` e exibição via URLs assinadas temporárias.
- **Autenticação de Conta Única:** não há fluxo de cadastro aberto na interface. O usuário pessoal é provisionado diretamente no painel do Supabase com cadastros públicos desativados.
- **Segredos fora do Git:** `.env.local` é ignorado pelo `.gitignore`; apenas a `VITE_SUPABASE_ANON_KEY` pública (protegida por RLS) é utilizada no client.

---

## Como Rodar Localmente

### Pré-requisitos
- **Bun** instalado
- Um projeto criado no **Supabase**

### 1. Instalar dependências
```bash
git clone <url-do-repositorio>
cd vision
bun install
```

### 2. Configurar variáveis de ambiente
Copie o arquivo de exemplo e preencha `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY` com as credenciais do seu projeto Supabase:

```bash
cp .env.example .env.local
```

### 3. Aplicar o schema no Supabase
1. Acesse **SQL Editor** no painel do seu projeto Supabase.
2. Cole e execute o conteúdo completo de [`supabase/schema.sql`](supabase/schema.sql).
3. Em **Authentication → Providers → Email**, mantenha o login por e-mail/senha ativo e desative **Allow new users to sign up**.
4. Em **Authentication → Users**, crie manualmente a sua conta pessoal.

### 4. Iniciar em desenvolvimento
```bash
bun run dev
```

A aplicação ficará disponível localmente na porta `5173`.

### Scripts Disponíveis

| Comando | Descrição |
| :--- | :--- |
| `bun run dev` | Inicia o servidor de desenvolvimento Vite |
| `bun run typecheck` | Executa a checagem estrita de tipos (`tsc --noEmit`) |
| `bun test` | Roda os testes unitários da engine financeira |
| `bun run build` | Valida tipos e gera o bundle de produção em `dist/` |
| `bun run preview` | Pré-visualiza localmente o build de produção |

---

## Deploy & Instalação como PWA

### Deploy na Vercel
1. Importe o repositório na Vercel.
2. Configure **Build Command** como `bun run build` e **Output Directory** como `dist`.
3. Adicione `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY` em **Environment Variables**.

### Instalar no iPhone, iPad e Mac
- **iPhone / iPad (Safari):** abra a URL publicada, toque em **Compartilhar** e selecione **Adicionar à Tela de Início**.
- **Mac (Safari):** abra a URL publicada e acesse **Arquivo → Adicionar ao Dock**.

---

## Atalhos de Teclado

| Atalho | Ação |
| :--- | :--- |
| `⌘K` ou `Ctrl + K` | Abre a Command Palette (busca e ações rápidas) |
| `Shift + P` | Alterna o Modo Privacidade (desfoca valores em `R$`) |
| `Esc` | Fecha drawers, modais, `DatePicker` e a Command Palette |

---

## Autor

Desenvolvido por **saulgabriel** — projeto pessoal privado (`v0.1.0`).
