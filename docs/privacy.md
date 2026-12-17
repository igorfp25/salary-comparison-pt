# Privacidade

Este projeto foi desenhado para poder ser publicado como repositório público e hospedado no GitHub Pages sem expor dados salariais digitados por utilizadores.

## O que a aplicação não faz

- Não tem backend.
- Não tem base de dados.
- Não exige autenticação.
- Não usa cookies.
- Não usa `localStorage`.
- Não usa `sessionStorage`.
- Não envia dados por `fetch`, `XMLHttpRequest` ou `sendBeacon`.
- Não inclui ferramentas de analytics.

Estas garantias são também impostas pelo navegador: o `index.html` declara uma Content Security Policy com `connect-src 'none'`, que bloqueia qualquer pedido de rede feito pela página, e só permite scripts, estilos e imagens da própria origem.

## Onde os dados ficam

Os valores introduzidos no formulário ficam apenas em memória, no estado JavaScript da página aberta no navegador. Ao recarregar ou fechar o separador, esses valores desaparecem.

O utilizador pode, por iniciativa própria, exportar todas as simulações visíveis para um ficheiro JSON descarregado pelo navegador. Esse ficheiro pode conter dados salariais sensíveis; a aplicação mostra este aviso antes de o criar e não recebe nem guarda uma cópia. A exportação também pode ser protegida com uma palavra-passe, que nunca é guardada pela aplicação.

O utilizador também pode importar um ficheiro JSON escolhido no seu dispositivo. O ficheiro é lido e validado apenas no navegador, sem ser enviado ou guardado pela aplicação. A substituição da simulação em memória requer confirmação explícita.

## O que fica público

Num repositório público, ficam públicos:

- o código fonte;
- as regras de cálculo implementadas;
- as tabelas fiscais versionadas;
- exemplos iniciais incluídos no código.

Não ficam públicos os valores que cada utilizador digitar na página, desde que a aplicação continue sem mecanismos de armazenamento ou envio de dados.

## Atenção ao GitHub Pages

O GitHub Pages hospeda os arquivos estáticos e pode registrar metadados técnicos de acesso, como endereço IP do visitante, por motivos operacionais e de segurança da própria plataforma. Isso é independente desta aplicação.

## Checklist antes de publicar

Antes de fazer deploy, verificar que o código continua sem:

- `localStorage`;
- `sessionStorage`;
- `document.cookie`;
- chamadas `fetch`;
- chamadas `XMLHttpRequest`;
- chamadas `navigator.sendBeacon`;
- scripts externos de analytics;
- alterações à Content Security Policy do `index.html` que permitam ligações de rede ou origens externas.
