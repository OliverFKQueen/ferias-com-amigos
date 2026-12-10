# Telemóvel e tablet: plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Tornar o site confortável no telemóvel e no tablet, com marcação de dias por dois toques e um painel com os detalhes do dia na vista Grupo.

**Architecture:** A lógica de seleção (dois toques e intervalo de datas) passa para um módulo puro `selection.js`, testado com `node:test`.
O `app.js` escolhe o modo pelo `pointerType`: rato arrasta como hoje, toque e caneta usam o `click`.
O painel do dia e os ajustes de layout são HTML e CSS novos, sem dependências.

**Tech Stack:** HTML, CSS e JS em módulos ES, sem build. `node:test` para a lógica. Playwright (MCP) para a verificação no browser.

**Spec:** `docs/superpowers/specs/2026-12-09-telemovel-tablet-design.md`

## Global Constraints

- Sem dependências novas e sem passo de build.
- JS com chavetas Allman, sem emojis, ciclos explícitos em vez de cadeias de métodos quando razoável. Comentários explicam o porquê.
- Texto da interface, commits e documentação em PT-PT. Nunca usar `--`, `—` ou `-` como ligação entre frases.
- Limite de seleção: 400 dias (`MAX_SELECTION`, igual à guarda de `definir_dias`).
- Larguras a verificar: 360, 390, 768, 820 e 1024px. Sem scroll horizontal e sem erros na consola.
- No computador com rato, o arrasto e os tooltips ficam como estão.
- Commits sem co-autor automático.

## Review Focus

- Scroll com o dedo a começar em cima de um dia não pode marcar nada nem fixar um início (Task 3, passo de verificação com `touchscreen` e `mouse.wheel`).
- O `reload` automático de 60 em 60 segundos não pode perder o início pendente (Task 3, o início vive no `state` e é pintado no `renderDay`).
- Tocar num dia passado ou sem sessão iniciada: dia passado é ignorado; sem sessão abre o login (Task 3).
- Segundo toque antes do primeiro (intervalo para trás) marca o mesmo intervalo (Task 2, teste `tapDay` invertido).
- Painel aberto ao mudar de ano, de vista ou de página fecha-se e não mostra um dia de outro ano (Task 4).

---

### Task 1: `npm test` funciona no Node 22

**Files:**
- Modify: `package.json:6`

- [ ] **Step 1:** Correr `npm test`. Esperado: FAIL com `Cannot find module ...\tests`.
- [ ] **Step 2:** Mudar o script para `"test": "node --test"` (o Node encontra `tests/*.test.js` sozinho).
- [ ] **Step 3:** Correr `npm test`. Esperado: todos os testes passam (14 no ramo do PR #1).
- [ ] **Step 4:** Commit `Corrige npm test no Node 22`.

### Task 2: módulo puro de seleção

**Files:**
- Create: `selection.js`
- Create: `tests/selection.test.js`
- Modify: `app.js` (remover `dateRange` local e importar de `selection.js`)

**Interfaces:**
- Produces: `dateRange(a: string, b: string, today: string, max: number): string[]`, datas ISO de `min(a,b)` a `max(a,b)`, nunca antes de `today`, com no máximo `max + 1` datas (o `+1` permite ao chamador detetar "demasiado grande", como hoje).
- Produces: `tapDay(pending: string | null, date: string): { pending: string | null, range: [string, string] | null }`. Sem `pending`: `{ pending: date, range: null }`. Com `pending`: `{ pending: null, range: [pending, date] }`.

- [ ] **Step 1: testes a falhar** em `tests/selection.test.js`:
  - `dateRange('2027-07-10', '2027-07-12', '2027-01-01', 400)` dá `['2027-07-10', '2027-07-11', '2027-07-12']`.
  - `dateRange('2027-07-12', '2027-07-10', ...)` dá o mesmo (invertido).
  - `dateRange('2026-12-01', '2026-12-12', '2026-12-09', 400)` começa em `'2026-12-09'`.
  - `dateRange('2027-01-01', '2028-12-31', '2027-01-01', 400).length === 401`.
  - `tapDay(null, '2027-07-10')` dá `{ pending: '2027-07-10', range: null }`.
  - `tapDay('2027-07-10', '2027-07-05')` dá `{ pending: null, range: ['2027-07-10', '2027-07-05'] }`.
  - `tapDay('2027-07-10', '2027-07-10')` dá `range: ['2027-07-10', '2027-07-10']`.
- [ ] **Step 2:** `npm test`. Esperado: FAIL, módulo não existe.
- [ ] **Step 3:** Criar `selection.js` (usa `addDays` de `ranking.js`) e trocar no `app.js` as chamadas para `dateRange(a, b, todayIso(), MAX_SELECTION)`.
- [ ] **Step 4:** `npm test`. Esperado: PASS.
- [ ] **Step 5:** No browser (rato, 1280px), arrastar 3 dias em "Os meus dias" e confirmar que ficam marcados.
- [ ] **Step 6:** Commit `Lógica de seleção num módulo puro`.

### Task 3: marcar dias com dois toques

**Files:**
- Modify: `app.js` (estado, `renderToolbar`, `renderDay`, `paintSelection`, eventos do calendário)
- Modify: `index.html:89` (linha de ajuda com botão Cancelar)
- Modify: `styles.css:536-542` e regras `.day`

**Interfaces:**
- Consumes: `tapDay`, `dateRange` da Task 2.
- Produces: `state.tapStart: string` (`''` quando não há início pendente) e `clearTapStart(): void`, usado pelas Tasks 4 e 5.

- [ ] **Step 1:** `.calendar` passa de `touch-action: none` para `touch-action: manipulation`.
- [ ] **Step 2:** `onPointerDown` só inicia arrasto quando `event.pointerType === 'mouse'`. Novo `onCalendarClick(event)` ligado ao `click` do calendário trata apenas toques: guarda o último `pointerType` visto no `pointerdown` e ignora o `click` se foi `mouse`. Mesmas guardas de hoje: vista `me`, dia não passado, sessão iniciada (senão `openLogin(false)`).
- [ ] **Step 3:** Com `tapDay`, o primeiro toque guarda `state.tapStart` e volta a desenhar; o segundo chama `applySelection(dateRange(...))` e limpa.
- [ ] **Step 4:** `renderDay` dá a classe `tap-start` ao dia de `state.tapStart`. Estilo: contorno de 2px na cor de texto e ligeiro destaque, visível sobre qualquer estado.
- [ ] **Step 5:** Linha de ajuda: com início pendente mostra "Toca no último dia, ou no mesmo para marcar só esse." e um botão "Cancelar" (`#tap-cancel`). Sem início, em dispositivos de toque (`matchMedia('(pointer: coarse)')`) mostra "Escolhe um estado e toca no primeiro e no último dia."; com rato, o texto de hoje.
- [ ] **Step 6:** `clearTapStart()` é chamado ao mudar de estado, de ano, de vista, de página e no "Cancelar".
- [ ] **Step 7: verificação** com Playwright num contexto `hasTouch: true, isMobile: true` a 390x844, em `?demo`:
  - `tap` em 10 jul e depois em 14 jul com "Posso tirar" marca 5 dias `s-posso`.
  - `tap` em 14 jul e depois em 10 jul marca os mesmos 5.
  - `tap` duas vezes no mesmo dia marca só esse.
  - Um gesto de scroll que começa num dia (`touchscreen` com movimento, ou `mouse.wheel` com o cursor sobre o calendário) muda `scrollY` e não deixa `tap-start` nem marcas novas.
  - Contexto normal com rato a 1280px: arrastar continua a marcar.
- [ ] **Step 8:** Commit `Marcar dias com dois toques no telemóvel e tablet`.

### Task 4: painel do dia na vista Grupo

**Files:**
- Modify: `index.html` (novo `<aside id="day-sheet" class="day-sheet" hidden>` com título, lista e botão fechar)
- Modify: `app.js` (`buildDayDetails`, `openDaySheet`, `closeDaySheet`)
- Modify: `styles.css`

**Interfaces:**
- Produces: `buildDayDetails(date: string, people: Person[], info: DayInfo | undefined, holiday: string): { title: string, summary: string, groups: Array<{ label: string, names: string }> }`. `buildTooltip` passa a usar esta função, para o tooltip e o painel dizerem o mesmo.
- Produces: `openDaySheet(date: string): void`, `closeDaySheet(): void`.

- [ ] **Step 1:** Clique ou toque num dia não passado na vista Grupo abre o painel com: data (`formatDate`), feriado se houver, "X de N podem", e as linhas Férias marcadas, Podem tirar, Não podem, Sem resposta (só as que têm nomes).
- [ ] **Step 2:** Painel fixo no fundo, largura total no telemóvel, até 420px centrado no tablet e computador, com `padding-bottom: env(safe-area-inset-bottom)`. O dia escolhido fica com a classe `sheet-day`.
- [ ] **Step 3:** Fecha com o botão, com Escape, ao mudar de ano, de vista ou de página. Tocar noutro dia troca o conteúdo.
- [ ] **Step 4:** O texto de ajuda da vista Grupo passa a "Quanto mais escuro, mais amigos podem. Toca num dia para ver quem." em toque, e mantém "Passa o rato..." com rato, acrescentando "ou clica".
- [ ] **Step 5: verificação** Playwright em toque a 390px com os dados de exemplo: tocar em 10 jul mostra os nomes certos por estado; mudar para "Os meus dias" fecha o painel; no computador o `title` continua presente.
- [ ] **Step 6:** Commit `Painel com quem pode em cada dia, na vista Grupo`.

### Task 5: ajustes de layout

**Files:**
- Modify: `index.html` (topo, filtros da página Todos)
- Modify: `app.js` (`scrollToCurrentMonth`, botão de filtros)
- Modify: `styles.css` (regras `@media (max-width: 760px)` nas linhas 812 e 1346, e uma nova para tablet se for preciso)

**Interfaces:**
- Consumes: `clearTapStart` da Task 3, `closeDaySheet` da Task 4.

- [ ] **Step 1: topo.** Até 760px esconde `#who-label`; o avatar fica e "Trocar" continua tocável. O nome do grupo usa o espaço livre e só corta com reticências se mesmo assim não couber. Verificar a 360px com o nome "Grupo demo" inteiro.
- [ ] **Step 2: mês atual.** Ao carregar e ao escolher o ano atual na página Calendário, se não houver `state.scrollTo`, a página desce até ao mês de hoje (sem animação no carregamento). Noutros anos fica em janeiro.
- [ ] **Step 3: filtros da página Todos.** Até 760px, Estado e Pessoas ficam dentro de um bloco recolhido com um botão "Filtros" que mostra quantos filtros estão ativos (por exemplo "Filtros · 2 ocultos"). O mês fica sempre visível. Acima de 760px tudo fica aberto como hoje.
- [ ] **Step 4: tablet.** A fila de meses da Todos desliza com o mês ativo visível (`scrollIntoView` em `inline: 'nearest'`) e sem cortar "Dez" a meio no fim. "todas" e "nenhuma" ficam numa linha própria por baixo de "Pessoas".
- [ ] **Step 5: alvos de toque.** Botões de estado, separadores, anos, chips e "Trocar" com pelo menos 40px de altura até 1024px de largura.
- [ ] **Step 6: verificação** Playwright em toque a 360, 390, 768, 820 e 1024px, nas três páginas: capturas, `scrollWidth === clientWidth`, consola sem erros. Rever cada captura com olho de pixel perfection e corrigir o que estiver mal.
- [ ] **Step 7:** Commit `Topo, filtros e alvos de toque para telemóvel e tablet`.

### Task 6: documentação e verificação final

**Files:**
- Modify: `README.md` (como marcar no telemóvel; remover a menção ao botão "Atualizar", que não existe)
- Modify: `CLAUDE.md` (tabela de ficheiros com `selection.js`)

- [ ] **Step 1:** Atualizar README e CLAUDE.md.
- [ ] **Step 2:** `npm test`. Esperado: todos passam.
- [ ] **Step 3:** Repetir as verificações de toque das Tasks 3 e 4 e uma passagem com rato a 1280px.
- [ ] **Step 4:** Commit `Documentação do uso em telemóvel`.
