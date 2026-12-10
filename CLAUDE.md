# Férias com amigos

Calendário partilhado para um grupo de amigos marcar dias de férias e encontrar a melhor janela para uma saída. Detalhes de uso e configuração no `README.md`.

## Estado e publicação

- Site: https://oliverfkqueen.github.io/ferias-com-amigos/ (GitHub Pages, ramo `main`, raiz). Atualiza sozinho 1 a 2 minutos depois de um merge.
- Repositório: `OliverFKQueen/ferias-com-amigos`.
- Backend: projeto Supabase cujo URL e chave publishable estão em `config.js` (pública por natureza).
- Identidade git local do repositório: `OliverFKQueen <59960479+OliverFKQueen@users.noreply.github.com>`.

## Regras que não se quebram

- `main` está protegido por PR. Trabalhar num ramo, abrir pull request e deixar o merge para o utilizador. Nunca fazer push direto para `main`.
- `supabase/codigos.txt` tem o código do grupo e está no `.gitignore`. Nunca o publicar, commitar nem colar em lado nenhum. Se faltar, o utilizador lê o código no SQL Editor do Supabase com `select nome, codigo from grupos;`.
- Nunca usar nem pedir a chave secret do Supabase (`sb_secret_...`). O site só usa a publishable.
- Em relatórios, mascarar segredos mostrando só os 3 últimos caracteres.

## Arquitetura

- HTML, CSS e JS puro em módulos ES, sem build. Única dependência: `@supabase/supabase-js@2`, carregado pelo CDN jsDelivr só quando não é demo.
- Segurança no Supabase: RLS ativo em todas as tabelas e nenhuma política, por isso o acesso direto é negado. Todo o acesso passa por funções RPC `security definer` (`obter_grupo`, `entrar`, `adicionar_pessoa`, `remover_pessoa`, `definir_dias`, `definir_pais`) que exigem o código do grupo (`?g=` no URL) e, para escrever, a password da pessoa.
`definir_pais` é a exceção decidida pelo Daniel: autentica quem faz o pedido e deixa mudar o país de qualquer pessoa do mesmo grupo, sem papel de administrador.
- Password de cada pessoa é o próprio nome, guardada como SHA-256 de `lower(trim(password))`. Serve para evitar enganos, não é segurança forte (documentado no README).
- `supabase/schema.sql` pode ser corrido de novo sem perder dados. Não usa pgcrypto.
- Quando o `schema.sql` muda, o Daniel tem de o correr no SQL Editor antes do merge. O site aguenta um servidor por atualizar: sem `pais`, assume Portugal.
- Modo demo (`?demo`, ou quando `config.js` tem valores de exemplo): backend em `localStorage` em `api.js` que imita as RPCs.

| Ficheiro | Papel |
|---|---|
| `app.js` | Estado, páginas por hash (`#calendario`, `#todos`, `#melhores`, `#definicoes`), calendário anual, arrasto (rato) ou dois toques (toque e caneta), painel do dia, feriados por país com bandeiras, login |
| `api.js` | RPCs Supabase ou backend demo |
| `ranking.js` | Lógica pura: disponibilidade por dia e ordenação das janelas |
| `selection.js` | Lógica pura da seleção: intervalo de datas e marcação por dois toques |
| `holidays.js` | Feriados por país (`pessoas.pais`): Portugal (Páscoa pelo algoritmo gregoriano anónimo; Carnaval facultativo) e Inglaterra (`GB-ENG`, testado contra o gov.uk). `COUNTRIES` tem de bater certo com o `check` em `schema.sql` |
| `tests/` | `node:test`, sem dependências |

Ordenação das janelas: pessoas confirmadas desc, pessoas sem "não posso" desc, pontuação desc (marcado 1.0, posso 0.8, sem resposta 0.3, não 0), data mais cedo.

## Correr e verificar

- Testes: `npm test` (Node 18 ou superior).
- Demo local: `python -m http.server 8765` e abrir `http://localhost:8765/?demo`. Em `http` não seguro o `crypto.randomUUID` pode falhar fora de localhost.
- Depois de mudar UI, verificar no browser (sem erros na consola, sem overflow a 390 px), não só os testes.

## Estilo

- Prosa, commits e PRs em PT-PT. Nunca usar `--`, `—` ou `-` como ligação entre frases.
- JS com chavetas Allman, sem emojis, ciclos explícitos em vez de cadeias de métodos quando razoável.
- Comentários explicam o porquê, não o quê.
