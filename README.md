# Gestão de Estoque — Compras, Recebimento e Expedição

> **No ar, testável agora (GitHub Pages):** https://morgadoxss.github.io/gestao-de-estoque/ · **Portfólio:** https://morgadoxss.github.io/portfolio/ · **Autor:** Guilherme Broggio Sousa ([@Morgadoxss](https://github.com/Morgadoxss))

![Tela real do Gestão de Estoque](docs/preview.jpg)

Dashboard de **compras e controle de estoque** que simula a rotina de uma
indústria de vidro: compra de matéria-prima e embalagem, recebimento,
expedição para entrega e saída para o e-commerce. Os produtos acabados
seguem linhas reais do catálogo público da Nadir Figueiredo — copo
americano, taças Paulista/Windsor/Barone, pratos **Duralex** (Pétala,
Astral) e utilidades **Marinex** (assadeiras, lasanheira, potes Facilita
Vap com tampa, tigelas) — e a embalagem reflete esse uso amplo: colmeia
divisora para copos, taças e pratos, caixas para potes e assadeiras.

> Criei este projeto de portfólio inspirado na minha experiência
> profissional com compras e estoque em indústria vidreira, onde trabalhei
> na área. As
> linhas de produto são do catálogo público; **todos os dados são
> fictícios** (fornecedores, preços e quantidades inventados) — nenhum
> dado interno de empresa real é usado, e o site não usa logo/marca.

## Estudo de caso

- **Problema:** na minha rotina como assistente administrativo na Nadir (indústria de vidro), compras de insumos, recebimento, estoque, expedição e notas fiscais de entrada precisavam bater — qualquer divergência em planilha solta travava o setor.
- **O que eu fiz:** transformei esse fluxo em sistema web (React, TypeScript e Node) unindo matérias-primas, embalagens e produtos acabados, pedidos de compra, movimentações, notas fiscais e dashboard estilo Power BI com segmentadores e cross-filtering.
- **Resultado:** fluxo de compras a expedição centralizado e no ar no GitHub Pages, testável agora sem login, com KPIs de valor em estoque, alertas de mínimo e movimentação dos últimos 14 dias.

## O que ele faz

- **Dashboard** — relatório estilo Power BI (canvas cinza, visuais brancos,
  segmentadores de categoria/tipo/período com cross-filtering, cartões de
  KPI, colunas entradas x saídas, rosca por categoria e matriz de itens
  com barra de dados): valor em estoque, itens abaixo do estoque mínimo,
  compras do mês, entradas × saídas, gráfico de movimentação dos últimos
  14 dias, itens mais movimentados e pedidos aguardando recebimento.
- **Estoque** — matérias-primas (areia sílica, barrilha, calcário,
  feldspato), embalagens (colmeia divisora p/ copos e taças, divisora p/
  pratos, caixa p/ 12 copos, caixa p/ 6 taças, caixa reforçada p/ potes
  e assadeiras, pallet, filme stretch, fita, etiqueta) e produto acabado
  (Copo Americano 190 ml, Long Drink Cylinder 300 ml, Caneca Americana,
  taças Paulista/Windsor/Barone, pratos Duralex Pétala/Astral, assadeira
  e lasanheira Marinex, pote Facilita Vap com tampa, tigela, jarra), com
  saldo, unidade, estoque mínimo, custo médio e alerta de reposição.
- **Movimentações** — entrada (recebimento), saída para entrega/expedição,
  saída para e-commerce e ajuste de inventário, com histórico filtrável.
  Saída maior que o saldo é bloqueada.
- **Compras** — pedidos de compra por fornecedor com fluxo
  Pendente → Aprovado → Aguardando entrega → Recebido; ao receber, a
  entrada no estoque é automática e o custo médio é recalculado
  (ponderado). Item abaixo do mínimo sugere a compra já preenchida.
- **Notas fiscais de entrada** — levantamento do setor, só de entrada:
  quantas NFs chegaram na semana/mês/período, de quais produtos e
  quanto chegou de cada um, quantas já deram entrada no estoque e
  quantas aguardam, valor total entrado, gráfico de NFs por semana e
  lista com itens expansíveis. Registrar a NF que chegou (com pedido de
  compra vinculado, quando houver) e clicar em “Dar entrada” lança os
  itens no estoque referenciando a NF e recalcula o custo médio — sem
  deixar lançar a mesma NF duas vezes. O dashboard resume as NFs do mês.

## Stack

React + Vite + TypeScript + Tailwind CSS no front-end; Express +
TypeScript no servidor; persistência em JSON com seed realista gerado em
relação à data de subida (últimos ~30 dias de movimentação). Visual
mobile-first, azul como cor principal, tema claro/escuro.

## Como rodar

```bash
npm install
npm run build
npm start        # http://localhost:3000
```

Desenvolvimento: `npm run dev` (front, com proxy para a API) e
`npm run dev:server` após um build do servidor.

## API (resumo)

| Rota | Descrição |
|---|---|
| `GET /api/health` | saúde do serviço e contadores |
| `GET /api/dashboard` | métricas, séries diárias p/ segmentadores, alertas |
| `GET /api/items?search=&category=&belowMin=1` | itens com saldo e valor |
| `GET /api/movements?type=&itemId=&days=` | histórico de movimentações |
| `POST /api/movements` | registra entrada/saída/ajuste (valida saldo) |
| `GET /api/orders?status=` | pedidos de compra |
| `POST /api/orders` | cria pedido (nasce Pendente) |
| `PATCH /api/orders/:id/status` | muda status; `recebido` gera entrada no estoque |
| `GET /api/invoices?period=week\|month\|custom&from=&to=` | levantamento de NFs de entrada: resumo, por produto, gráfico semanal |
| `POST /api/invoices` | registra NF de entrada que chegou (aguardando entrada) |
| `POST /api/invoices/:id/enter` | dá entrada no estoque pelos itens da NF (uma vez só) |

## Autor

Desenvolvido por **Guilherme Broggio Sousa** ([@Morgadoxss](https://github.com/Morgadoxss)),
estudante de Análise e Desenvolvimento de Sistemas (ADS) na UMC.

**Site (GitHub Pages):** https://morgadoxss.github.io/gestao-de-estoque/
