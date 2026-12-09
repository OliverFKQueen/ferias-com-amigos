# Telemóvel e tablet

## Porquê

Os amigos vão abrir o link do grupo sobretudo no telemóvel.
Hoje o site não transborda, mas no toque não se usa bem.
O caso mais grave é o calendário: tem `touch-action: none`, por isso com o dedo em cima dele a página não faz scroll, e no telemóvel ele ocupa o ecrã inteiro.

## Objetivos

- Marcar dias no telemóvel e no tablet sem lutar contra o scroll.
- Ver quem pode num dia, na vista Grupo, sem rato.
- Calendário, Todos e Melhores datas confortáveis a 360px, 390px, 768px, 820px e 1024px.
- No computador, tudo continua a funcionar como hoje (arrastar com o rato, tooltips).

## Fora de âmbito

- App instalável (PWA), modo offline, notificações.
- Mudar a lógica das sugestões ou dos dados.

## Anti-objetivos

- Um gesto escondido que ninguém descobre sozinho.
- Marcar dias por engano ao fazer scroll.

## Abordagens

- **A) Tocar no primeiro e no último dia (escolhida).**
  O primeiro toque fixa o início e o segundo marca o intervalo.
  É simples, descobre-se com uma linha de ajuda e o scroll fica livre.
- B) Carregar sem largar e arrastar.
  Fica igual ao computador, mas é um gesto escondido.
- C) Um mês de cada vez, com o arrasto a bloquear o scroll.
  Menos scroll, mas vê-se menos de uma vez e continua a haver conflito dentro do mês.

O Daniel escolheu a A.

## Desenho

### Marcar dias por toque

- O modo depende do dispositivo de entrada (`pointerType`), não da largura do ecrã.
  Rato: arrasto como hoje.
  Toque e caneta: modo de toques.
- O calendário passa a `touch-action: manipulation`, para o scroll funcionar e o duplo toque não fazer zoom.
- No modo de toques, a ação acontece no `click`, que o browser só dispara num toque e nunca num scroll.
- Primeiro toque num dia futuro: o dia fica destacado como início e a linha de ajuda passa a "Toca no último dia (ou no mesmo para só esse). Cancelar".
- Segundo toque: aplica o estado ativo a todo o intervalo, para a frente ou para trás, com o mesmo `dateRange` e o mesmo limite de 400 dias.
- Mudar de estado, de ano, de vista ou tocar em "Cancelar" limpa o início pendente.

### Ver quem pode, na vista Grupo

- Tocar num dia abre um painel fixo no fundo do ecrã com o mesmo conteúdo do tooltip atual (data, quantos podem, nomes por estado, feriado).
- Fecha com o botão de fechar, com Escape, ou ao tocar noutro dia (troca o conteúdo).
- No computador o tooltip com o rato fica, e o clique também abre o painel.

### Ajustes de layout (decisões minhas)

- Topo no telemóvel: o nome do grupo tem prioridade; o nome da pessoa esconde-se e fica só o avatar com "Trocar".
- Calendário no telemóvel: mantêm-se os 12 meses em coluna. Ao abrir o ano atual, a página desce até ao mês de hoje.
- Todos no telemóvel: Estado e Pessoas ficam recolhidos num botão "Filtros", com o mês sempre visível. No tablet ficam abertos.
- Todos no tablet: a fila de meses desliza sem cortar o último, e "todas / nenhuma" deixa de partir mal.
- Alvos de toque com pelo menos 40px nos botões principais.

### Correção à parte

- `npm test` falha no Node 22 porque `node --test tests/` trata a pasta como módulo.
  Passa a `node --test`, que encontra os testes sozinho.

## Verificação

- Testes da lógica nova do intervalo por toques em `node:test`, se ficar numa função pura.
- Playwright com toque emulado (`hasTouch`, `isMobile`) a 360, 390, 768, 820 e 1024px: marcar um intervalo, fazer scroll por cima do calendário sem marcar nada, abrir o painel na vista Grupo.
- Rato no computador: arrastar continua igual.
- Sem scroll horizontal e sem erros na consola em todas as larguras.

## Para quem constrói

- Nomes de classes, animação do painel e texto exato das ajudas.
- Se o painel do dia reutiliza `buildTooltip` ou uma versão estruturada dele.
