# Férias com amigos

Calendário partilhado para um grupo de amigos encontrar a melhor janela de dias para uma saída.

Cada pessoa marca os seus dias:

| Estado | Significado |
|---|---|
| Férias marcadas | Já tem férias nesses dias |
| Posso tirar | Pode pedir férias nesses dias |
| Não posso | Indisponível |
| (sem marca) | Ainda não respondeu |

O menu ☰ no canto superior esquerdo dá acesso a quatro páginas: **Calendário** (página principal, `#calendario`), **Todos** (`#todos`), **Melhores datas** (`#melhores`) e **Definições** (`#definicoes`).

A página **Todos** mostra uma grelha mês a mês, com uma linha por pessoa e uma coluna por dia, com o que cada um marcou. Filtra por mês, por estado e por pessoas. No telemóvel, os filtros de estado e de pessoas ficam recolhidos num botão **Filtros**, que indica quantos estão ocultos. A última linha, "Podem", conta quantos dos selecionados têm férias marcadas ou podem tirar, e mostra ✓ quando todos podem.

O calendário assinala os feriados com um fundo âmbar e a bandeira do país no canto do dia.
O Carnaval, facultativo, tem a bandeira esbatida e nenhum fundo.
Os fins de semana têm um tom ligeiramente diferente.

Cada pessoa vê os feriados do país da sua empresa: Portugal (por defeito) ou Inglaterra.
O país escolhe-se na página **Definições**, onde qualquer pessoa com sessão iniciada pode mudar o seu e o dos outros.
Em "Os meus dias" aparecem só os feriados do teu país.
Na vista Grupo aparecem os de todos os países do grupo, com a bandeira de cada um.
Na página Todos, cada linha só fica a âmbar nos feriados da empresa dessa pessoa.
Os feriados de Inglaterra seguem as regras do gov.uk, com dias de compensação, mas os feriados pontuais (jubileus, coroações) não entram, porque não seguem regra nenhuma.
Os feriados não mudam o cálculo das melhores datas.

O calendário mostra um ano inteiro (escolhido no topo: ano atual e os dois seguintes; em dezembro abre já no ano seguinte). Os dias que já passaram ficam a cinzento e não se podem marcar. No telemóvel, ao abrir o Calendário, a página salta logo para o mês de hoje. Há duas vistas:

- **Os meus dias**: para marcar o teu estado.
  Com rato, clica ou arrasta sobre os dias.
  No telemóvel ou no tablet, toca no primeiro dia e depois no último (ou duas vezes no mesmo, para marcar só esse); assim o scroll continua livre.
  Uma barra no fundo do ecrã lembra o dia de início e deixa cancelar.
- **Grupo**: mapa de calor, mais escuro quanto mais amigos podem (verde forte = todos). Um ponto vermelho indica que alguém não pode. Passar o rato por cima mostra os nomes, e clicar ou tocar num dia abre um painel com quem pode, quem não pode e quem ainda não respondeu.

A página "Melhores datas" mostra até 9 janelas para a duração escolhida (3, 5, 7, 10 ou 14 dias), ordenadas por:

1. pessoas confirmadas em todos os dias da janela;
2. pessoas sem nenhum "não posso";
3. pontuação (férias marcadas valem mais do que "posso tirar", e estas mais do que sem resposta);
4. data mais cedo.

As janelas listadas não se sobrepõem e só aparecem as que têm pelo menos uma pessoa confirmada. Clicar numa abre o Calendário na vista Grupo, com esses dias destacados.

## Experimentar sem configurar nada

```
python -m http.server 8765
```

Abrir `http://localhost:8765/?demo`. Os dados ficam só no `localStorage` desse browser. Os nomes de base e as passwords funcionam igual. Enquanto `config.js` tiver os valores de exemplo, a app arranca sempre em modo demo.

## Configurar a sério (Supabase, gratuito)

1. Criar conta e projeto em https://supabase.com.
2. No projeto, abrir **SQL Editor**, colar o conteúdo de `supabase/schema.sql` e correr.
3. Ainda no SQL Editor, ver o código do grupo criado:
   ```sql
   select nome, codigo from grupos;
   ```
   Para mudar o nome do grupo: `update grupos set nome = 'Os do costume';`
4. No botão **Connect** do projeto (ou em **Settings > API Keys**), copiar o *Project URL* e a chave *publishable* (`sb_publishable_...`) para `config.js`. Nunca usar a chave *secret* (`sb_secret_...`) no site.
5. Publicar a pasta num alojamento estático (ver abaixo).
6. Partilhar com os amigos o link `https://<endereço>/?g=<codigo>`.

Ao abrir o link aparece um pop-up para escolher quem és. O grupo já vem com Afonso, Bia, Shadow, Saruga, VK, Aara, Lucas, Marta, Daniel, Fabio e Marcelo. A password de cada pessoa é o próprio nome (maiúsculas e espaços nas pontas não contam). Quem não estiver na lista pode adicionar-se no pop-up, e a password fica a ser o nome que escreveu. A sessão fica guardada no browser; "Trocar de pessoa" no topo volta a abrir o pop-up.

Para alterar a password de alguém, no SQL Editor:

```sql
update pessoas set senha_hash = _hash_senha('nova password') where nome = 'Daniel';
```

Para remover alguém: `delete from pessoas where nome = 'Nome';` (apaga também os seus dias).

Quando uma versão nova do site traz alterações a `supabase/schema.sql` (por exemplo, a coluna `pais` dos feriados), é preciso corrê-lo de novo no SQL Editor; não apaga dados.
Até lá, o site assume Portugal para todos e mudar o país dá erro.

## Publicar

Qualquer alojamento de ficheiros estáticos serve. Com GitHub Pages:

1. Criar um repositório e enviar estes ficheiros.
2. **Settings > Pages**, origem `main` / raiz.
3. O endereço fica `https://<utilizador>.github.io/<repositório>/?g=<codigo>`.

## Segurança

A chave em `config.js` é pública por natureza. A proteção funciona assim:

- todas as tabelas têm RLS ativo e nenhuma política, por isso a chave pública não lê nem escreve diretamente;
- o acesso passa apenas pelas funções `obter_grupo`, `entrar`, `adicionar_pessoa`, `remover_pessoa`, `definir_dias` e `definir_pais`, que exigem o código do grupo;
- alterar os dias de uma pessoa exige a password dessa pessoa, verificada no servidor (guardada como hash SHA-256);
- mudar o país dos feriados de alguém exige a password de quem faz a mudança, e só funciona dentro do mesmo grupo.

Limitação a ter presente: como a password é o nome, qualquer amigo que saiba isso consegue entrar como outro. Serve para evitar enganos, não para impedir quem queira fazer batota. Quem tiver o link do grupo vê os dias de todos. Se o link se espalhar, gera-se um código novo:

```sql
update grupos set codigo = replace(gen_random_uuid()::text, '-', '') where nome = 'Amigos';
```

## Estrutura

| Ficheiro | Papel |
|---|---|
| `index.html`, `styles.css` | Página e estilos |
| `app.js` | Estado, calendário anual, vistas, seleção por arrasto ou toques, painel do dia, melhores datas, definições, login |
| `api.js` | Chamadas às funções Supabase, ou backend demo em `localStorage` |
| `ranking.js` | Lógica pura de disponibilidade e ordenação das janelas |
| `selection.js` | Lógica pura da seleção de dias (intervalo e dois toques) |
| `holidays.js` | Feriados por país: Portugal (com Carnaval facultativo) e Inglaterra (com dias de compensação) |
| `config.js` | URL e chave do Supabase |
| `supabase/schema.sql` | Tabelas, RLS, funções, grupo inicial e nomes de base (pode ser corrido de novo sem perder dados) |
| `tests/` | Testes da lógica (`npm test`, Node 18 ou superior) |

Os dados são atualizados automaticamente a cada 60 segundos, ou ao recarregar a página.
