---
name: vision-motion-video
description: Padrao oficial para planejar, prototipar e produzir videos motion (Reels/TikTok 9:16 ou 16:9) do aplicativo Vision, seguindo rigorosamente o DESIGN.md. Use sempre que o usuario pedir para criar um video, reel, teaser, demo animada, preview interativo ou roteiro Remotion para o Vision, divulgacao de novas features, lancamentos ou campanhas visuais do projeto.
---

# vision-motion-video

Define o padrao visual, ritmico, sonoro e de aprovacao para qualquer video motion do aplicativo Vision. Garante fidelidade absoluta ao `DESIGN.md` e mixagem equilibrada entre voz, trilha instrumental e efeitos sonoros tateis.

## Quando Usar

- Criacao de Reels ou TikToks (9:16) para lancamento, divulgacao ou demonstracao do Vision.
- Prototipagem de amostras interativas em Canvas antes da renderizacao final em Remotion.
- Videos de novas funcionalidades, atualizacoes, comparativos ou campanhas de aquisicao do Vision.
- Roteirizacao, direcao de som (SFX + trilha + narracao) e especificacao tecnica de composicoes Remotion do projeto.

## Principios Inegociaveis (Fidelidade ao DESIGN.md)

Leia `DESIGN.md` na raiz do projeto antes de desenhar qualquer cena. Todo video do Vision precisa parecer uma extensao natural da interface real do produto.

- **BrandMark oficial:** use exclusivamente o SVG oficial (`viewBox="0 0 24 24"`, `<path d="M5.5 13.75a6.5 6.5 0 0 1 13 0H5.5Z" fill="currentColor" />` e `<rect x="2.5" y="15.75" width="19" height="1.75" rx="0.4" fill="currentColor" />`). Nunca invente ou substitua a logo.
- **Paleta Light Editorial (padrao de abertura):** `--bg: #F6F3EC`, `--bg-subtle: #EDE8DD`, `--surface: #FCFBF7`, `--surface-elevated: #FFFFFF`, `--border: #DDD6C7`, `--text-hero: #171614`, `--text-muted: #6E6A61`, `--accent: #1D4D3E`, `--milestone: #A87C3E`, `--danger: #B84233`.
- **Paleta Dark Nature (padrao de virada e encerramento):** `--bg: #111412`, `--bg-subtle: #161A17`, `--surface: #1B201D`, `--surface-elevated: #222824`, `--border: #2B332E`, `--text-hero: #F2EFE9`, `--text-muted: #9CA39B`, `--accent: #5EA88A`, `--milestone: #D8B982`, `--danger: #E06D5E`.
- **Tipografia obrigatoria:** `Instrument Serif` para titulos editoriais de alto impacto, `Plus Jakarta Sans` para UI e texto corrido, e `IBM Plex Mono` com `tabular-nums` para todos os valores em `R$`, porcentagens, datas e indices.
- **Geometria e padroes da UI:** raios contidos (`4px` badges, `6px` controles/toasts, `8px` cards/drawers/modais, `rounded-full` apenas em pills de navegacao e selo do BrandMark), grades hairline `1px`, marcas de registro `+` em `--accent`, `ConstructionPlaceholder` arquitetonico, `ProgressBar` com ticks de `25/50/75%`, `.glass-tab-bar` (Liquid Glass) e `.privacy-value` (`blur(7px)` apenas em valores `R$`).
- **Profundidade 3D arquitetonica:** crie tridimensionalidade usando camadas reais da interface do Vision em perspectiva (`perspective`, `rotateX/Y`, paralaxe de cards, drawers e strips). Nunca adicione objetos 3D genericos (moedas douradas, vidro esmeralda brilhante, neons, particulas exageradas ou emojis).

## Fluxo de Producao

### 1. Alinhamento Rapido (Antes de Gerar)

Antes de construir o video, confirme o plano enxuto com o usuario em ate 1 mensagem curta contendo:

- Formato e duracao alvo (padrao: `9:16`, `1080x1920`, `60 FPS`, `18s a 26s` para Reels/TikTok).
- Objetivo e mensagem central do video (ex.: gancho de dor -> demonstracao da feature -> fechamento).
- Sequencia de cenas com timing estimado e transicao de tema (padrao: abertura em **Light Editorial** -> View Transition de `280ms cubic-bezier(0.22, 1, 0.36, 1)` -> encerramento em **Dark Nature**).
- Roteiro falado em `pt-BR` direto, ritmado e sem clichês publicitarios.

So avance para a geracao apos aprovacao do plano (ou se o usuario pedir explicitamente para gerar direto).

### 2. Audio em 3 Camadas Equilibradas

Todo video do Vision deve combinar tres camadas de audio mixadas para soar nitido tanto em fones quanto em alto-falantes de celular:

1. **Narracao (`pt-BR`):** voz masculina ou feminina limpa, ritmo firme e pausas naturais entre frases. Meca os timestamps reais das pausas do audio gerado para sincronizar cada corte de cena a fala. Volume base: `0.88`.
2. **Trilha instrumental minimalista:** eletronica ambiente moderna (~108 a 116 BPM), sem vocais, com pulso leve e espaco limpo nos medios. Aplique corte leve na regiao vocal (`1200 Hz`, `-2.5 dB`, `Q=0.9`), normalizacao `-16 LUFS`, fade-in curto (`0.35s`) e fade-out suave (`1.8s`). Sincronize a entrada do pulso ritmico com o corte principal de revelacao da marca ou da feature. Aplique ducking dinamico: `0.23-0.25` durante a fala, subindo para `0.32-0.36` nas revelacoes e no encerramento em Dark Nature.
3. **Efeitos sonoros tateis (SFX):** som editorial preciso (estilo Apple Taptic / Braun / Keynote), nunca exagerado nem imperceptivel. Passe os SFX por um barramento com `DynamicsCompressorNode` (`threshold: -12`, `ratio: 6`) para cortar a mix com clareza em qualquer dispositivo:
   - `pulse`: impacto arquitetonico em 2 camadas (punch medio `210->64 Hz` + sub `98->42 Hz` + transiente curto) para abertura, revelacao do BrandMark e virada Dark Nature.
   - `taptic`: clique mecanico duplo (transiente ceramico `2200->480 Hz` + corpo `340->105 Hz`) para toques de botao e entrada de cards.
   - `tick`: tick mecanico curto (`1950->860 Hz`) em sequencia rapida durante contagem ou recalculo ao vivo de valores `R$`.
   - `air`: whoosh filtrado (`360->2800 Hz`) para cortes de cena e deslizamento de drawers.
   - `riser`: crescendo suave de `400ms` preparando a entrada do BrandMark e a transicao para Dark Nature.
   - `privacy`: obturador magnetico reverso (`2400->360 Hz`) ao ativar desfoque de privacidade.
   - `milestone` e `finale`: triade harmonica limpa (`E5 -> B5 -> F#6`) ao concluir meta e acorde quente em Dark Nature no fechamento.

### 3. Amostra Interativa (Preview em Canvas)

Antes do render final em Remotion, entregue uma amostra HTML autocontida (`9:16`) com:

- Stage central `540x960` escalado de forma responsiva com overlay inicial "Assistir Amostra" (para desbloquear audio no navegador).
- Controles independentes no topo: `Safe Zone IG` (guias de area segura do Instagram/TikTok), `Narracao: On/Off`, `Musica: On/Off` e `SFX: On/Off`.
- Barra inferior com play/pause, scrubber de timeline, timecode (`00:00.0 / 00:XX.0`) e chips clicaveis por cena disparando o cue sonoro daquele ponto.
- Legendas sincronizadas estilizadas como `Toast` do `DESIGN.md` posicionadas dentro da zona segura vertical.

### 4. Entrega para Producao (Remotion)

Quando o usuario aprovar a amostra:

- Exporte a especificacao completa ou codigo das cenas em Remotion mantendo os mesmos tokens CSS/Tailwind do `DESIGN.md`, os arquivos de audio separados (`vo.mp3`, `bgm.mp3`) e o mapa de cues de SFX em frames (`60 FPS`).
- Respeite sempre os metadados pessoais do projeto (`saulgabriel`, nunca referencias corporativas externas).

## Checklist de Verificacao

Antes de apresentar qualquer amostra ao usuario, valide:

- Nenhum asset fora do `DESIGN.md` (zero logos inventadas, zero 3D dourado/neon, zero emojis).
- Todos os numeros monetarios e percentuais usam `IBM Plex Mono` com `font-variant-numeric: tabular-nums`.
- Nenhum texto ou componente critico invade as margens bloqueadas pelo `Safe Zone IG` (topo, coluna direita de botoes e rodape de legenda).
- As tres camadas de audio (voz, musica e SFX) funcionam sincronizadas no play, no pause, no scrubber, no loop e ao clicar nos chips de cena.
- `SFX` claramente audiveis mesmo em alto-falante de notebook ou celular, sem abafar a narracao.

## Erros Comuns a Evitar

- **SFX baixos demais:** ganhos abaixo de `0.20` sem compressor desaparecem sob a narracao em alto-falantes pequenos. Use sempre camadas com transiente medio-agudo + barramento comprimido.
- **Musica competindo com a voz:** nunca deixe a trilha no mesmo plano da narracao; aplique corte leve em `1.2 kHz` e ducking automatico durante a fala.
- **Excesso de texto na tela:** em `9:16` rapido, limite cada headline a 2-5 palavras grandes em `Instrument Serif` e deixe a interface real contar o resto.
- **Quebra de safe zone:** mantenha headlines, cards principais e legendas entre `14%` e `78%` da altura do frame `9:16`.
