# Bíblia Livre

Leitor da Bíblia Livre (BLIVRE) em português, com busca, marcadores (fita de papel), modo escuro e ajuste de letra. Funciona sem internet depois de aberto: dê dois cliques em `index.html` ou sirva a pasta por HTTP.

## Fonte e licença do texto
Todas as Escrituras em português citadas são da Bíblia Livre (BLIVRE), Copyright © Diego Santos, Mario Sérgio e Marco Teles, https://sites.google.com/site/biblialivre/ — fevereiro de 2018.

Texto obtido de https://github.com/blivre/BibliaLivre (versão 2018.2.0, arquivos USFM simplificados, Novo Testamento Nestle 1904).

Licença [Creative Commons Atribuição 3.0 Brasil](https://creativecommons.org/licenses/by/3.0/br/). Reprodução permitida com atribuição.

## Estrutura
- `index.html`, `estilo.css`, `app.js`, `config.js`: o aplicativo (JavaScript puro).
- `data/<livro>/<capitulo>.json` e `.js`: um arquivo por capítulo; `data/index.*` e `data/busca.N.*`: lista de livros e índice de busca em partes.
