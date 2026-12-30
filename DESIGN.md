# DESIGN.md — Vision

> **Veja o ano. Construa o ritmo.**  
> Guia oficial do sistema de design do **Vision** (Vision Board Financeiro 2027) — estética editorial arquitetônica, paleta dupla (**Light Editorial** e **Dark Nature**), tipografia de alto contraste e navegação adaptativa nativa para iPhone, iPad e Mac.

---

## 1. Identidade & Filosofia Visual

O Vision troca a frieza de planilhas e dashboards neon por uma linguagem de **editorial financeiro arquitetônico**: calma, precisa, tátil e orientada a propósito.

### Pilares do Design
- **Papel quente vs. floresta noturna:** dois temas completos com personalidade própria (**Light Editorial** como padrão e **Dark Nature** opcional), alternados com crossfade via View Transitions API.
- **Superfícies planas, fronteiras nítidas:** em vez de sombras pesadas em cards, o layout se estrutura com bordas hairline (`1px`), divisores internos via `gap-px bg-border` e marcas de registro (`+`).
- **Tensão tipográfica intencional:** títulos expressivos em serifa condensada (`Instrument Serif`), leitura limpa em sans geométrica (`Plus Jakarta Sans`) e dados rigorosamente alinhados em monoespaçada tabular (`IBM Plex Mono`).
- **Privacidade elegante sob demanda:** o **Modo Privacidade** (`Shift + P`) aplica desfoque suave apenas nos valores em `R$`, mantendo fotos, títulos, índices e percentuais legíveis.
- **Zero diálogos nativos:** nenhuma interação recorre a `alert()`, `confirm()`, `prompt()` ou popovers nativos de data — tudo segue o mesmo sistema visual (`InlineConfirm`, `ToastProvider`, `DatePicker` editorial em portal).
- **Um único sistema de navegação por viewport:** nada de barras duplicadas entre topo e rodapé.

### Referências Visuais no Repositório
- Board (Light Editorial): `docs/screenshots/board-light.jpg`
- Ritmo 2027 (Dark Nature): `docs/screenshots/ritmo-dark.jpg`
- Mobile PWA (Light & Dark): `docs/screenshots/mobile-pwa.jpg`

---

## 2. Cores & Tokens Semânticos

Definidos em `src/index.css` via CSS Custom Properties e expostos ao Tailwind CSS v4 através de `@theme inline`.

| Token CSS | Classe Tailwind (`@theme`) | Light Editorial (`[data-theme="light"]`) | Dark Nature (`[data-theme="dark"]`) | Uso Semântico |
| :--- | :--- | :--- | :--- | :--- |
| `--bg` | `bg-bg` / `text-bg` | `#F6F3EC` | `#111412` | Canvas principal da página e `meta[name="theme-color"]` |
| `--bg-subtle` | `bg-bg-subtle` | `#EDE8DD` | `#161A17` | Trilhas de progresso, placeholders de capa, avisos neutros e hover secundário |
| `--surface` | `bg-surface` | `#FCFBF7` | `#1B201D` | Cards, faixas de síntese, drawers, modais e login card |
| `--surface-elevated` | `bg-surface-elevated` | `#FFFFFF` | `#222824` | Inputs, botões secundários, pills ativos, toasts e popovers |
| `--border` | `border-border` / `bg-border` | `#DDD6C7` | `#2B332E` | Bordas hairline e linhas de grade (`gap-px bg-border`) |
| `--text-hero` | `text-text-hero` | `#171614` | `#F2EFE9` | Títulos, valores principais, itens ativos e texto primário |
| `--text-muted` | `text-text-muted` | `#6E6A61` | `#9CA39B` | Rótulos, metadados, placeholders, descrições e itens inativos |
| `--accent` | `bg-accent` / `text-accent` | `#1D4D3E` | `#5EA88A` | Ações primárias, progresso em andamento, status `No ritmo`, marca `+` e marca `BrandMark` |
| `--accent-contrast` | `text-accent-contrast` | `#FCFBF7` | `#111412` | Texto e ícones sobre fundo `--accent` |
| `--milestone` | `bg-milestone` / `text-milestone` | `#A87C3E` | `#D8B982` | Marcos (25/50/75/100%) atingidos e metas concluídas (`100%`) |
| `--danger` | `bg-danger` / `text-danger` | `#B84233` | `#E06D5E` | Status `Acelerar`, saldos negativos, erros de validação e ações destrutivas |

### Regras de Uso de Cor
- **Nunca hardcode cores hex** em componentes React; use sempre os tokens semânticos (`bg-surface`, `text-text-hero`, `border-border`, etc.).
- **Seleção de texto:** `color-mix(in srgb, var(--accent) 22%, transparent)` com texto em `--text-hero`.
- **Backdrops de overlay:** `bg-black/35` (drawers) e `bg-black/40` (modais).
- **Transição de tema:** `document.startViewTransition` com `280ms cubic-bezier(0.22, 1, 0.36, 1)` (reduzida para `1ms` em `prefers-reduced-motion: reduce`), atualizando `data-theme`, `color-scheme`, `backgroundColor` e recriando `meta[name="theme-color"]` para repintar a barra de status do Safari/iOS standalone.
- **Anti-FOUC:** script síncrono no `<head>` de `index.html` aplica `data-theme`, `data-privacy`, `colorScheme`, `backgroundColor` e `theme-color` antes da hidratação.

---

## 3. Tipografia

Fontes carregadas via Google Fonts em `index.html`:

| Papel | Família | Pesos | Fallback | Token Tailwind |
| :--- | :--- | :--- | :--- | :--- |
| Display / Editorial | `Instrument Serif` | `400` (normal + italic) | `Georgia, "Times New Roman", serif` | `font-serif` |
| Interface & Leitura | `Plus Jakarta Sans` | `400, 500, 600, 700` | `-apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif` | `font-sans` |
| Dados, Valores & Índices | `IBM Plex Mono` | `400, 500, 600` | `ui-monospace, SFMono-Regular, Menlo, monospace` | `font-mono` |

### Escala Tipográfica

| Elemento | Classe / Estilo | Observação |
| :--- | :--- | :--- |
| Título de página (`H1`) | `font-serif text-4xl sm:text-5xl leading-[1.05] tracking-tight` | Ex.: *Vision Board* |
| Título de card (`GoalCard`) | `font-serif text-[1.7rem] leading-[1.08] tracking-tight line-clamp-2` | Máx. 2 linhas |
| Wordmark do header | `font-serif text-[22px] sm:text-2xl leading-none tracking-tight` | `Vision` |
| Hero numérico (Sobra do mês) | `font-mono text-3xl sm:text-4xl tracking-tight tabular-nums` | `<Money />` |
| Figura de síntese (`SynthesisStrip`) | `font-mono text-2xl font-medium tracking-tight tabular-nums` | `<Money />` |
| Figura secundária (`CashSummary`) | `font-mono text-lg sm:text-xl tabular-nums` | `<Money />` |
| Corpo padrão / subtítulo | `font-sans text-sm sm:text-[15px] leading-relaxed text-text-muted` | `max-w-2xl` em cabeçalhos |
| Botão padrão / Input | `font-sans text-sm` (`text-xs` em `sm`) | `font-medium` em botões |
| Rótulo editorial (`monoLabel`) | `font-mono text-[11px] uppercase tracking-[0.12em] text-text-muted` | Labels de campo e seções |
| Metadado de seção (`SectionLabel`) | `font-mono text-[11px] uppercase tracking-[0.14em] text-text-muted` | Precedido por `+` em `--accent` |
| Micro-label / Badge / Kbd | `font-mono text-[10px] uppercase tracking-[0.1em–0.14em] leading-none tabular-nums` | `PaceBadge`, `⌘K`, `⇧P`, ticks `%` |
| Aba mobile (Liquid Glass) | `font-sans text-[10.5px] sm:text-[11px] font-medium leading-none tracking-[0.01em]` | 4 abas + `Buscar` |

### Regras Numéricas Obrigatórias
- Todo valor monetário, data, percentual, contador e índice (`01 / 04`) **deve** usar `tabular-nums` (`font-variant-numeric: tabular-nums`).
- Valores em `R$` usam `<Money />` (`font-mono tabular-nums whitespace-nowrap`) e prefixo explícito `−` (`\u2212`) para valores negativos ou saídas e `+` quando `sign="plus"`.
- Aritmética sempre em centavos inteiros (`int8`), formatados em `pt-BR`.

---

## 4. Espaçamento, Raios & Elevação

### Container & Grid
- **Container principal:** `max-w-6xl mx-auto`
- **Padding lateral:** `px-4 sm:px-6 lg:px-8`
- **Padding vertical (`<main>`):** `pt-5 pb-[calc(7rem+env(safe-area-inset-bottom))] sm:pt-8 sm:pb-32 lg:pt-10 lg:pb-12` (reserva espaço para a cápsula flutuante em `< 1024px`)
- **Ritmo vertical de página (`PageTransition`):** `space-y-8`
- **Grid de metas (`BoardPage`):** `grid-cols-1 gap-6 md:grid-cols-2 xl:grid-cols-3`
- **Faixas de métricas (`SynthesisStrip`, `CashSummary`):** células internas com `grid gap-px bg-border` (cria linhas divisórias exatas de `1px` sem bordas duplas)

### Raios de Borda (Raio Arquitetônico Contido)
| Nível | Valor | Uso |
| :--- | :--- | :--- |
| Micro | `4px` | `PaceBadge` |
| Controle (`--radius-sm`) | `6px` | Inputs, textareas, selects, botões retangulares, icon buttons, toasts, `InlineConfirm`, banners |
| Superfície (`--radius-md`) | `8px` | `GoalCard`, `SynthesisStrip`, `CashSummary`, `LoginPage` card, `ModalShell`, topo do `DrawerShell` mobile |
| Sem canto | `0px` | `DrawerShell` no desktop (`md:rounded-none md:border-l`) |
| Cápsula | `rounded-full` | Barra de navegação desktop, controles utilitários do header, seletor de tema, `BrandMark` no header, Liquid Glass Tab Bar mobile |

### Elevação & Sombras
O Vision é propositalmente contido: **cards e painéis no fluxo não usam drop shadow** — apenas `border border-border`. Sombras ficam restritas a elementos flutuantes:
- **Pill ativo (header desktop / seletor de tema):** `shadow-[0_1px_2px_rgba(0,0,0,0.06)]`
- **Toasts:** `shadow-[0_12px_32px_-16px_rgba(0,0,0,0.35)]`
- **Drawer mobile (bottom sheet):** `shadow-[0_-24px_48px_-24px_rgba(0,0,0,0.35)]`
- **Drawer desktop (painel lateral):** `shadow-[-24px_0_48px_-24px_rgba(0,0,0,0.3)]`
- **Modal:** `shadow-[0_24px_64px_-24px_rgba(0,0,0,0.45)]`

---

## 5. Liquid Glass & Safe Areas (PWA)

A barra inferior flutuante em mobile/tablet (`< 1024px`) usa o padrão **iOS 27 Floating Liquid Glass Pill Tab Bar**, definido em `src/index.css`:

- **`.glass-tab-bar`:**
  - `backdrop-filter: blur(24px) saturate(165%)` (com `-webkit-backdrop-filter`)
  - Light: fundo `color-mix(in srgb, var(--surface-elevated) 78%, transparent)`, borda `88%`, sombra externa `0 12px 32px -8px rgba(23, 22, 20, 0.14)` + reflexo interno `inset 0 1px 0 rgba(255, 255, 255, 0.65)`.
  - Dark: fundo `color-mix(in srgb, var(--surface-elevated) 76%, transparent)`, borda `95%`, sombra `0 16px 38px -8px rgba(0, 0, 0, 0.55)` + reflexo interno `inset 0 1px 0 rgba(255, 255, 255, 0.08)`.
- **`.glass-tab-pill` (aba ativa):**
  - Light: `color-mix(in srgb, var(--accent) 12%, var(--surface-elevated))` com borda `color-mix(in srgb, var(--accent) 22%, transparent)`.
  - Dark: `color-mix(in srgb, var(--accent) 18%, var(--surface))` com borda `color-mix(in srgb, var(--accent) 30%, transparent)`.
- **Utilitários de safe-area (`viewport-fit=cover`):**
  - `.pt-safe`: `padding-top: env(safe-area-inset-top)`
  - `.pb-safe`: `padding-bottom: max(0.5rem, env(safe-area-inset-bottom))`
  - `.pb-safe-float`: `padding-bottom: max(1rem, calc(env(safe-area-inset-bottom) + 0.625rem))`

---

## 6. Navegação & Arquitetura de Layout

| Breakpoint | Cabeçalho Superior (`sticky top-0 z-30`) | Navegação Inferior |
| :--- | :--- | :--- |
| **Mobile** (`< 640px`) | `h-14`, `BrandMark` + `Vision`, botão compacto de tema (lua/sol) e ícone de privacidade (`h-8 w-8`). | Cápsula `.glass-tab-bar` (`max-w-[440px]`) com `Board`, `Caixa`, `Ritmo`, `Sync` + `Buscar` (`⌘K`). |
| **Tablet** (`640px–1023px`) | `h-16`, `BrandMark` + `Vision`, seletor segmentado `Editorial / Nature` e botão de privacidade com `⇧P`. | Cápsula `.glass-tab-bar` compacta centralizada (`sm:min-w-[78px]` por aba). |
| **Desktop** (`>= 1024px`) | `h-16`, grid real de 3 colunas (`lg:grid-cols-[1fr_auto_1fr]`): marca à esquerda, **pill nav centralizado**, utilitários à direita (`⌘K`, `Editorial / Nature`, `Privacidade ⇧P`). Badge `2027` visível em `xl+`. | **Nenhuma** (não compete com o Dock do macOS). |

### Estrutura de Páginas (Seções Numeradas)
- `01 / 04` · **BOARD** — *Vision Board* (`BoardPage`)
- `02 / 04` · **CAIXA** — Fluxo de caixa mensal Jan–Dez 2027 (`CaixaPage`)
- `03 / 04` · **RITMO** — Linha do tempo anual e projeções (`RitmoPage`)
- `04 / 04` · **SYNC** — Status Supabase Realtime, sync manual e backup JSON (`SyncPage`)
- **Login** — Tela editorial centralizada (`max-w-md`) sem cadastro público (`LoginPage`)

---

## 7. Componentes & Padrões de UI

### Marca & Iconografia
- **`BrandMark` (`src/components/BrandMark.tsx`):** SVG *Horizon* em grade `24×24` — semicírculo nascente (`path`) sobre linha-base arquitetônica (`rect`, `rx="0.4"`), preenchido com `currentColor`.
- **Ícones:** `lucide-react` exclusivamente, `strokeWidth={1.75}` em estado padrão e `strokeWidth={2.1}` na aba ativa da barra flutuante mobile.
- **Marca de registro (`+`):** símbolo tipográfico monoespaçado em `--accent` precedendo títulos de seção, cabeçalhos de card e toasts.

### Primitivos Compartilhados (`src/components/ui/styles.ts`)
- **Inputs / Textarea:** altura `h-10` (`min-h-[104px]` para textarea), `rounded-[6px]`, `border-border bg-surface-elevated px-3 text-sm`, foco `focus:border-accent focus:ring-2 focus:ring-accent/15`, inválido `aria-[invalid=true]:border-danger`.
- **Botões (`buttonClass(variant, size)`):**
  - Variantes: `primary` (`bg-accent text-accent-contrast border-accent`), `secondary` (`bg-surface-elevated border-border hover:bg-bg-subtle`), `ghost` (`text-text-muted hover:text-text-hero`), `danger` (`border-danger/40 text-danger hover:bg-danger/5`).
  - Tamanhos: `sm` (`h-8 px-3 text-xs`) e `md` (`h-10 px-4 text-sm`).
- **`iconButton`:** `h-9 w-9 rounded-[6px] border-border bg-surface-elevated`.
- **`SelectBox`:** `<select>` nativo estilizado com `appearance-none pr-9` e ícone `ChevronDown` posicionado à direita.

### Componentes de Domínio
- **`PageHeader`:** linha de índice (`+ 01 / 04 / BOARD`), `H1` em `Instrument Serif`, subtítulo `max-w-2xl` e slot `actions` alinhado à base direita (`border-b border-border pb-6`).
- **`GoalCard`:** topo com índice formatado (`01 · VIAGENS · 10/2027`) + `PaceBadge`; capa `aspect-[4/3]` com `border-y border-border`; título serif `line-clamp-2`; rodapé fixo (`mt-auto`) com `ProgressBar` fina, valores `<Money />` e botão `+ Aportar` (`h-8`).
- **`GoalCover`:** renderiza a capa WebP/JPEG/PNG assinada com `object-cover` ou, quando ausente, o **ConstructionPlaceholder** arquitetônico em SVG (`viewBox="0 0 400 300"`): grade `50px`, diagonais, retângulo central `200×150`, círculo `r=75`, degrau ascendente ecoando a marca, três `+` nos cantos e legenda mono `CATEGORIA · Sem capa`.
- **`ProgressBar`:** trilha `bg-bg-subtle` (`h-[3px]` fina ou `h-[5px]` regular), preenchimento `--accent` (muda automaticamente para `--milestone` em `>= 100%` ou `tone="milestone"`), marcas verticais opcionais em `25%`, `50%` e `75%` (`ticks`).
- **`PaceBadge`:** micro-etiqueta `rounded-[4px] border px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-[0.1em]` com marcador quadrado `h-1 w-1 bg-current`:
  - `No ritmo` → `border-accent/30 text-accent`
  - `Acelerar` → `border-danger/30 text-danger`
  - `Concluída` → `border-milestone/40 text-milestone`
- **`SynthesisStrip` & `CashSummary`:** cartões estruturados em células com `gap-px bg-border`, cabeçalho/rodapé hairline e barra consolidada com legendas de marcos (`25%`, `50%`, `75%`, `100%`).
- **`DatePicker`:** calendário editorial `pt-BR` renderizado em portal (nunca é cortado por modais ou drawers).
- **`DrawerShell`:** bottom sheet em `< 768px` (`top-[4dvh] rounded-t-[8px]`) e painel lateral direito em `>= 768px` (`md:w-[min(620px,100vw)] md:rounded-none md:border-l`).
- **`ModalShell`:** ancorado na base no mobile e centralizado em `sm+` (`sm:max-w-lg` em `md`, `sm:max-w-2xl` em `lg`, `max-h-[92dvh]`).
- **`InlineConfirm`:** confirmação expansível inline (substitui `window.confirm()`), com foco automático no botão cancelar (`data-autofocus`).
- **`ToastProvider`:** fila máxima de 3 avisos no rodapé (`bottom-24 md:bottom-6`), auto-dismiss em `3600ms`, marcador `+` colorido (`--accent` ou `--danger`).
- **`CommandPalette` (`⌘K` / `Ctrl+K`):** busca instantânea agrupada em *Navegação*, *Ações rápidas*, *Metas 2027* e *Aporte rápido*.

---

## 8. Camadas (Z-Index) & Movimento

### Escala de Camadas
| `z-index` | Camada |
| :--- | :--- |
| `z-30` | Header fixo e Floating Glass Pill Tab Bar |
| `z-50` | `DrawerShell` (ex.: `GoalDrawer`) |
| `z-[60]` | `ModalShell` (ex.: `AporteModal`, `DistributeModal`, `CommandPalette`) |
| `z-[70]` | `ToastProvider` (feedback transitório) |

### Linguagem de Movimento (`motion/react`)
- **Curva editorial padrão:** `[0.22, 1, 0.36, 1]` (saída ágil, pouso suave sem overshoot).
- **Transições de página (`PageTransition`):** `opacity: 0, y: 6` → `opacity: 1, y: 0` em `0.22s`.
- **Modais (`ModalShell`):** `opacity: 0, y: 16` → `y: 0` em `0.24s`.
- **Cards (`GoalCard`):** `layout="position"`, entrada `y: 8` em `0.28s`.
- **Drawers (`DrawerShell`):** `tween` em `0.34s` (`y: '100%'` no mobile, `x: '100%'` no desktop).
- **Barras de progresso (`ProgressBar`):** largura animada em `0.6s`.
- **Pills de navegação ativos (`layoutId`):** mola (`spring`) com `stiffness: 460, damping: 36`.
- **Modo Privacidade (`.privacy-value`):** `filter: blur(7px)` + `opacity: 0.72` com transição de `180ms`.
- **Acessibilidade:** respeita `prefers-reduced-motion: reduce`.

---

## 9. Acessibilidade & Boas Práticas

### Atributos Obrigatórios
- Navegação ativa com `aria-current="page"`.
- Toggles (tema e privacidade) com `aria-pressed`.
- Drawers e modais com `role="dialog"`, `aria-modal="true"`, `aria-labelledby`, foco controlado e fechamento via `Esc` (`useDialogBehavior`).
- Barras de progresso com `role="progressbar"`, `aria-valuemin={0}`, `aria-valuemax={100}`, `aria-valuenow` e `aria-label`.
- Toasts com `role="status"` e `aria-live="polite"`.
- Elementos decorativos (`+`, `BrandMark`, grid SVG, ticks) sempre com `aria-hidden="true"`.
- Valores em modo privacidade recebem `user-select: none` e revelam suavemente ao receber foco (`:focus`).

### Faça / Não Faça

| Faça | Não Faça |
| :--- | :--- |
| Use os tokens semânticos (`bg-surface`, `text-accent`, `border-border`) | Hardcode cores hex ou misture paletas frias/neon |
| Use `tabular-nums` e `<Money />` para todo valor em `R$` | Exiba valores monetários em fonte proporcional ou sem alinhamento |
| Estruture cards e sínteses com borda `1px` e `gap-px bg-border` | Aplique sombras pesadas ou raios exagerados (`rounded-2xl`/`3xl`) em cards |
| Use `InlineConfirm`, `ToastProvider` e `DatePicker` editorial | Use `window.alert()`, `window.confirm()`, `window.prompt()` ou `<input type="date">` nativo |
| Mantenha um único menu de navegação por breakpoint | Duplique abas no topo e no rodapé simultaneamente |
| Mantenha `.privacy-value` exclusivamente nos valores monetários | Desfoque fotos, títulos ou percentuais no Modo Privacidade |
| Respeite `safe-area-inset-*` no header e na barra flutuante | Deixe conteúdo ou CTAs encobertos pela notch ou home indicator |
