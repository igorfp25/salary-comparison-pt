# Comparador de Salário PT

Aplicação estática para comparar propostas de remuneração para trabalhador subordinado em Portugal.

## Como usar localmente

O projeto usa apenas HTML, CSS e JavaScript nativo, sem dependências. Como os scripts são módulos ES, os navegadores bloqueiam-nos quando o `index.html` é aberto diretamente como ficheiro (`file://`); é preciso servir a pasta com um servidor local, por exemplo:

```sh
python -m http.server 8000 --bind 127.0.0.1
```

Depois abra `http://localhost:8000` no navegador.

## Testes e validação

É necessário ter Node.js 24 ou superior instalado para executar a suíte. Use `npm test` para executar os testes automatizados e `npm run check` para verificar a sintaxe dos pontos de entrada. O workflow em `.github/workflows/validate.yml` executa a verificação de sintaxe e os testes em cada push e pull request; um workflow de publicação pode depender deste resultado antes de fazer o deploy.

## Publicação gratuita

Este repositório foi pensado para GitHub Pages:

1. Faça push para o GitHub.
2. Em `Settings > Pages`, selecione `Deploy from a branch`.
3. Escolha a branch `main` e a pasta `/ (root)`.

## Estrutura

- `index.html`: tela principal.
- `styles.css`: estilos responsivos.
- `src/app.js`: estado, eventos e ligação entre módulos.
- `src/calculator.js`: regras de cálculo reutilizáveis.
- `src/data/`: tabelas versionadas de IRS, subsídio de alimentação e Segurança Social.
- `src/domain/`: modelos de propostas, rendimentos e descontos, e limites dos campos numéricos.
- `src/ui/`: renderização da interface (separadores das propostas, editor, resultados, diálogos).
- `src/features/`, `src/import/`, `src/export/`, `src/simulation/`: importação e exportação de simulações, incluindo a cifra local.
- `src/i18n/pt.js`: todos os textos da interface em português, preparados para futuras traduções.
- `docs/architecture.md`: arquitetura proposta e evolução do produto.
- `docs/privacy.md`: política técnica de privacidade e não persistência.

## Privacidade

A aplicação não usa backend, contas, cookies, analytics, `localStorage` ou `sessionStorage`.
Os valores digitados ficam apenas no estado temporário da página, em memória, e desaparecem ao recarregar ou fechar o separador.

Pode guardar todas as propostas visíveis num ficheiro JSON local. A aplicação mostra um aviso de dados sensíveis antes da exportação e pode proteger o ficheiro com uma palavra-passe que não é guardada.

Também pode importar uma exportação JSON e escolher entre substituir a simulação atual (com confirmação) ou adicionar as propostas importadas. Os ficheiros protegidos pedem a palavra-passe usada na exportação. Os ficheiros guardados por versões anteriores continuam a ser aceites: a configuração de RNH que tinham é aplicada a todas as propostas do ficheiro.

## Nota fiscal

Os cálculos são uma simulação baseada nas premissas configuradas e na tabela de IRS versionada no projeto. O objetivo é comparar o rendimento líquido anual de diferentes propostas:

- O IRS é estimado com as tabelas oficiais de retenção na fonte (casado, único titular, sem dependentes), aplicadas ao rendimento anual repartido por 14 pagamentos. Assim, propostas com o mesmo rendimento anual têm a mesma taxa, independentemente de pagarem 12 ou 14 salários.
- O limite de IRS do RNH (desligado por defeito) é definido em cada proposta, para poder comparar propostas com e sem RNH. A taxa de Segurança Social (11%) é igual para todas.
- Não inclui deduções nem o acerto anual da declaração de IRS.
- Os valores mensais são médias (total anual ÷ 12) para comparação, não o valor recebido em cada mês.

Para uso público, valide as regras e tabelas oficiais vigentes antes de publicar.
