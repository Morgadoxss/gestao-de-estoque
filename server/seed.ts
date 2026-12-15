import { InvoiceItem, Movement, NotaFiscalEntrada, PurchaseOrder, StoreData } from '../shared/types'

// Seed 100% fictício: fornecedores, preços e quantidades inventados.
// Os produtos acabados seguem linhas reais do catálogo público da
// Nadir Figueiredo (Duralex, Marinex, copo americano, taças Paulista/
// Windsor/Barone...) porque o autor trabalhou lá — mas nenhum dado
// interno, preço ou quantidade real da empresa é usado.
// As movimentações são geradas em relação ao momento da subida,
// para o dashboard nascer vivo (últimos ~30 dias).

function daysAgo(days: number, hour = 9): string {
  const d = new Date()
  d.setDate(d.getDate() - days)
  d.setHours(hour, Math.floor(Math.random() * 50), 0, 0)
  return d.toISOString()
}
function daysAhead(days: number): string {
  const d = new Date()
  d.setDate(d.getDate() + days)
  d.setHours(10, 0, 0, 0)
  return d.toISOString()
}

// pseudo-aleatório determinístico: o seed nasce igual a cada subida
let rngState = 42
function rnd(min: number, max: number): number {
  rngState = (rngState * 1103515245 + 12345) % 2147483648
  return Math.round(min + (rngState / 2147483648) * (max - min))
}

export function buildSeed(): StoreData {
  const items = [
    { id: 'areia', code: 'MP-001', name: 'Areia sílica (matéria-prima do vidro)', category: 'Materia-prima' as const, unit: 't', balance: 420, minStock: 300, avgCost: 185 },
    { id: 'barrilha', code: 'MP-002', name: 'Barrilha / carbonato de sódio', category: 'Materia-prima' as const, unit: 't', balance: 68, minStock: 80, avgCost: 2400 },
    { id: 'calcario', code: 'MP-003', name: 'Calcário dolomítico', category: 'Materia-prima' as const, unit: 't', balance: 95, minStock: 60, avgCost: 420 },
    { id: 'feldspato', code: 'MP-004', name: 'Feldspato moído', category: 'Materia-prima' as const, unit: 't', balance: 54, minStock: 40, avgCost: 610 },
    { id: 'pallet', code: 'EX-001', name: 'Pallet de madeira 1,00 x 1,20 m', category: 'Expedicao' as const, unit: 'un', balance: 340, minStock: 400, avgCost: 38 },
    { id: 'colmeia', code: 'EM-001', name: 'Colmeia de papelão divisora p/ copos e taças', category: 'Embalagem' as const, unit: 'un', balance: 12500, minStock: 15000, avgCost: 0.85 },
    { id: 'colmeia-pratos', code: 'EM-004', name: 'Colmeia/caixa divisora p/ pratos Duralex', category: 'Embalagem' as const, unit: 'un', balance: 6800, minStock: 4000, avgCost: 1.6 },
    { id: 'caixa12', code: 'EM-002', name: 'Caixa de papelão p/ 12 copos', category: 'Embalagem' as const, unit: 'un', balance: 8200, minStock: 5000, avgCost: 3.4 },
    { id: 'caixa6tacas', code: 'EM-005', name: 'Caixa de papelão p/ 6 taças', category: 'Embalagem' as const, unit: 'un', balance: 3900, minStock: 2500, avgCost: 4.2 },
    { id: 'caixa-potes', code: 'EM-006', name: 'Caixa reforçada p/ potes e assadeiras Marinex', category: 'Embalagem' as const, unit: 'un', balance: 2100, minStock: 3000, avgCost: 5.8 },
    { id: 'stretch', code: 'EX-002', name: 'Filme stretch p/ paletização', category: 'Expedicao' as const, unit: 'rolo', balance: 145, minStock: 80, avgCost: 62 },
    { id: 'fita', code: 'EM-003', name: 'Fita adesiva larga 48 mm', category: 'Embalagem' as const, unit: 'rolo', balance: 390, minStock: 200, avgCost: 8.5 },
    { id: 'etiqueta', code: 'OU-001', name: 'Etiqueta de expedição (rolo)', category: 'Outros' as const, unit: 'rolo', balance: 76, minStock: 50, avgCost: 24 },
    { id: 'americano', code: 'EC-002', name: 'Copo Americano 190 ml (cx c/ 24)', category: 'E-commerce' as const, unit: 'caixa', balance: 480, minStock: 250, avgCost: 42 },
    { id: 'longdrink', code: 'EC-001', name: 'Copo Long Drink Cylinder 300 ml (cx c/ 12)', category: 'E-commerce' as const, unit: 'caixa', balance: 640, minStock: 300, avgCost: 58 },
    { id: 'caneca', code: 'EC-005', name: 'Caneca Americana 270 ml (cx c/ 12)', category: 'E-commerce' as const, unit: 'caixa', balance: 260, minStock: 150, avgCost: 54 },
    { id: 'paulista', code: 'EC-006', name: 'Taça Paulista 250 ml (cx c/ 12)', category: 'E-commerce' as const, unit: 'caixa', balance: 320, minStock: 180, avgCost: 88 },
    { id: 'windsor', code: 'EC-007', name: 'Taça Windsor cerveja 330 ml (cx c/ 6)', category: 'E-commerce' as const, unit: 'caixa', balance: 275, minStock: 160, avgCost: 92 },
    { id: 'barone', code: 'EC-003', name: 'Taça Barone vinho 385 ml (cx c/ 6)', category: 'E-commerce' as const, unit: 'caixa', balance: 210, minStock: 140, avgCost: 96 },
    { id: 'prato-petala', code: 'EC-008', name: 'Prato raso Duralex Pétala (cx c/ 12)', category: 'E-commerce' as const, unit: 'caixa', balance: 390, minStock: 220, avgCost: 76 },
    { id: 'prato-astral', code: 'EC-009', name: 'Prato fundo Duralex Astral (cx c/ 12)', category: 'E-commerce' as const, unit: 'caixa', balance: 310, minStock: 200, avgCost: 72 },
    { id: 'assadeira', code: 'EC-010', name: 'Assadeira Marinex Celebrity 4 L (un)', category: 'E-commerce' as const, unit: 'un', balance: 420, minStock: 240, avgCost: 68 },
    { id: 'lasanheira', code: 'EC-011', name: 'Lasanheira Marinex 5,3 L (un)', category: 'E-commerce' as const, unit: 'un', balance: 185, minStock: 110, avgCost: 84 },
    { id: 'pote-facilita', code: 'EC-012', name: 'Pote Marinex Facilita Vap 1 L c/ tampa (cx c/ 6)', category: 'E-commerce' as const, unit: 'caixa', balance: 340, minStock: 200, avgCost: 110 },
    { id: 'tigela', code: 'EC-013', name: 'Tigela Marinex 1,5 L (cx c/ 6)', category: 'E-commerce' as const, unit: 'caixa', balance: 230, minStock: 130, avgCost: 78 },
    { id: 'jarra', code: 'EC-014', name: 'Jarra de vidro 1,5 L (un)', category: 'E-commerce' as const, unit: 'un', balance: 290, minStock: 160, avgCost: 46 },
  ]

  const suppliers = [
    { id: 'sup-mineradora', name: 'Mineradora Vale do Rio (fictícia)', city: 'Descalvado/SP', contact: 'vendas@valedorio.example', leadDays: 5 },
    { id: 'sup-quimica', name: 'Química Horizonte (fictícia)', city: 'Cubatão/SP', contact: 'pedidos@horizonte.example', leadDays: 7 },
    { id: 'sup-madeiras', name: 'Madeiras Serra Azul (fictícia)', city: 'Mogi das Cruzes/SP', contact: 'comercial@serraazul.example', leadDays: 3 },
    { id: 'sup-papelao', name: 'Papelão Forte Embalagens (fictícia)', city: 'Suzano/SP', contact: 'orcamento@papelaoforte.example', leadDays: 4 },
    { id: 'sup-plasticos', name: 'Plásticos Litoral (fictícia)', city: 'Guarulhos/SP', contact: 'vendas@plasticoslitoral.example', leadDays: 6 },
  ]

  const movements: Movement[] = []
  let mid = 1
  const add = (itemId: string, type: Movement['type'], qty: number, days: number, reason: string, ref?: string) => {
    movements.push({ id: `mov-${mid++}`, itemId, type, qty, reason, ref, createdAt: daysAgo(days, rnd(7, 17)) })
  }

  for (let d = 29; d >= 0; d--) {
    // consumo de matéria-prima da produção (saída p/ entrega interna/produção)
    if (d % 2 === 0) add('areia', 'saida_entrega', rnd(18, 30), d, 'Consumo do forno — produção do dia')
    if (d % 3 === 0) add('barrilha', 'saida_entrega', rnd(3, 6), d, 'Consumo do forno — produção do dia')
    if (d % 4 === 0) add('calcario', 'saida_entrega', rnd(2, 5), d, 'Consumo do forno — produção do dia')
    // expedição: pallet + embalagem saindo em entrega
    add('pallet', 'saida_entrega', rnd(25, 60), d, 'Expedição — carregamento p/ entrega')
    add('colmeia', 'saida_entrega', rnd(600, 1400), d, 'Colmeia p/ copos e taças — embalagem p/ expedição')
    add('colmeia-pratos', 'saida_entrega', rnd(220, 520), d, 'Divisora p/ pratos Duralex — embalagem p/ expedição')
    add('caixa12', 'saida_entrega', rnd(180, 420), d, 'Caixas de copos — embalagem p/ expedição')
    add('caixa6tacas', 'saida_entrega', rnd(90, 240), d, 'Caixas de taças — embalagem p/ expedição')
    add('caixa-potes', 'saida_entrega', rnd(70, 190), d, 'Caixas p/ potes/assadeiras Marinex — expedição')
    if (d % 2 === 1) add('stretch', 'saida_entrega', rnd(4, 9), d, 'Paletização da expedição')
    if (d % 3 === 1) add('fita', 'saida_entrega', rnd(8, 18), d, 'Fechamento de caixas')
    // e-commerce: produto acabado saindo p/ pedidos online
    add('americano', 'saida_ecommerce', rnd(10, 30), d, 'Pedidos e-commerce do dia')
    add('longdrink', 'saida_ecommerce', rnd(12, 38), d, 'Pedidos e-commerce do dia')
    add('prato-petala', 'saida_ecommerce', rnd(6, 20), d, 'Pedidos e-commerce do dia')
    add('pote-facilita', 'saida_ecommerce', rnd(5, 18), d, 'Pedidos e-commerce do dia')
    if (d % 2 === 0) add('paulista', 'saida_ecommerce', rnd(4, 14), d, 'Pedidos e-commerce do dia')
    if (d % 2 === 1) add('windsor', 'saida_ecommerce', rnd(4, 13), d, 'Pedidos e-commerce do dia')
    if (d % 3 === 0) add('barone', 'saida_ecommerce', rnd(3, 10), d, 'Pedidos e-commerce do dia')
    if (d % 3 === 1) add('prato-astral', 'saida_ecommerce', rnd(5, 16), d, 'Pedidos e-commerce do dia')
    if (d % 3 === 2) add('assadeira', 'saida_ecommerce', rnd(6, 18), d, 'Pedidos e-commerce do dia')
    if (d % 4 === 0) add('caneca', 'saida_ecommerce', rnd(4, 12), d, 'Pedidos e-commerce do dia')
    if (d % 4 === 2) add('tigela', 'saida_ecommerce', rnd(3, 11), d, 'Pedidos e-commerce do dia')
    if (d % 5 === 0) add('lasanheira', 'saida_ecommerce', rnd(3, 9), d, 'Pedidos e-commerce do dia')
    if (d % 5 === 2) add('jarra', 'saida_ecommerce', rnd(4, 12), d, 'Pedidos e-commerce do dia')
    // produção entrando no estoque de produto acabado
    if (d % 2 === 0) add('longdrink', 'entrada', rnd(30, 55), d, 'Produção — entrada de produto acabado')
    if (d % 3 === 0) add('americano', 'entrada', rnd(25, 45), d, 'Produção — entrada de produto acabado')
    if (d % 3 === 1) add('prato-petala', 'entrada', rnd(18, 36), d, 'Produção Duralex — entrada de produto acabado')
    if (d % 3 === 2) add('pote-facilita', 'entrada', rnd(14, 30), d, 'Produção Marinex — entrada de produto acabado')
    if (d % 4 === 0) add('paulista', 'entrada', rnd(10, 22), d, 'Produção — entrada de produto acabado')
    if (d % 4 === 1) add('windsor', 'entrada', rnd(10, 20), d, 'Produção — entrada de produto acabado')
    if (d % 4 === 2) add('assadeira', 'entrada', rnd(16, 34), d, 'Produção Marinex — entrada de produto acabado')
    if (d % 5 === 0) add('barone', 'entrada', rnd(8, 18), d, 'Produção — entrada de produto acabado')
    if (d % 5 === 1) add('prato-astral', 'entrada', rnd(14, 28), d, 'Produção Duralex — entrada de produto acabado')
    if (d % 6 === 0) add('lasanheira', 'entrada', rnd(10, 22), d, 'Produção Marinex — entrada de produto acabado')
    if (d % 6 === 3) add('caneca', 'entrada', rnd(10, 20), d, 'Produção — entrada de produto acabado')
    if (d % 7 === 0) add('tigela', 'entrada', rnd(8, 18), d, 'Produção Marinex — entrada de produto acabado')
    if (d % 7 === 3) add('jarra', 'entrada', rnd(12, 24), d, 'Produção — entrada de produto acabado')
  }
  // recebimentos de compras (entradas grandes e esporádicas)
  add('areia', 'entrada', 300, 24, 'Recebimento — pedido de compra', 'PC-2001')
  add('areia', 'entrada', 300, 10, 'Recebimento — pedido de compra', 'PC-2006')
  add('barrilha', 'entrada', 60, 18, 'Recebimento — pedido de compra', 'PC-2002')
  add('calcario', 'entrada', 80, 15, 'Recebimento — pedido de compra', 'PC-2003')
  add('feldspato', 'entrada', 40, 12, 'Recebimento — pedido de compra', 'PC-2004')
  add('pallet', 'entrada', 500, 20, 'Recebimento — pedido de compra', 'PC-2005')
  add('pallet', 'entrada', 400, 6, 'Recebimento — pedido de compra', 'PC-2009')
  add('colmeia', 'entrada', 20000, 16, 'Recebimento — pedido de compra', 'PC-2007')
  add('colmeia-pratos', 'entrada', 8000, 14, 'Recebimento — pedido de compra', 'PC-2017')
  add('caixa12', 'entrada', 6000, 9, 'Recebimento — pedido de compra', 'PC-2008')
  add('caixa6tacas', 'entrada', 4000, 11, 'Recebimento — pedido de compra', 'PC-2018')
  add('caixa-potes', 'entrada', 3500, 17, 'Recebimento — pedido de compra', 'PC-2019')
  add('stretch', 'entrada', 120, 13, 'Recebimento — pedido de compra', 'PC-2010')
  add('fita', 'entrada', 300, 11, 'Recebimento — pedido de compra', 'PC-2011')
  add('etiqueta', 'entrada', 60, 8, 'Recebimento — pedido de compra', 'PC-2012')
  add('colmeia', 'ajuste', -350, 5, 'Ajuste de inventário — avaria por umidade')
  add('pallet', 'ajuste', -22, 3, 'Ajuste de inventário — pallets quebrados')

  movements.sort((a, b) => a.createdAt.localeCompare(b.createdAt))

  const orders: PurchaseOrder[] = [
    { id: 'pc-2013', number: 2013, supplierId: 'sup-mineradora', itemId: 'areia', qty: 300, unitPrice: 182, total: 54600, status: 'aguardando_entrega', createdAt: daysAgo(3), expectedAt: daysAhead(2), receivedAt: null },
    { id: 'pc-2014', number: 2014, supplierId: 'sup-quimica', itemId: 'barrilha', qty: 80, unitPrice: 2380, total: 190400, status: 'aprovado', createdAt: daysAgo(1), expectedAt: daysAhead(6), receivedAt: null },
    { id: 'pc-2015', number: 2015, supplierId: 'sup-madeiras', itemId: 'pallet', qty: 600, unitPrice: 37.5, total: 22500, status: 'pendente', createdAt: daysAgo(0), expectedAt: daysAhead(3), receivedAt: null },
    { id: 'pc-2016', number: 2016, supplierId: 'sup-papelao', itemId: 'colmeia', qty: 25000, unitPrice: 0.82, total: 20500, status: 'aguardando_entrega', createdAt: daysAgo(2), expectedAt: daysAhead(2), receivedAt: null },
    { id: 'pc-2020', number: 2020, supplierId: 'sup-papelao', itemId: 'caixa-potes', qty: 5000, unitPrice: 5.6, total: 28000, status: 'aguardando_entrega', createdAt: daysAgo(1), expectedAt: daysAhead(3), receivedAt: null },
    { id: 'pc-2009', number: 2009, supplierId: 'sup-madeiras', itemId: 'pallet', qty: 400, unitPrice: 38, total: 15200, status: 'recebido', createdAt: daysAgo(9), expectedAt: daysAgo(6), receivedAt: daysAgo(6) },
    { id: 'pc-2006', number: 2006, supplierId: 'sup-mineradora', itemId: 'areia', qty: 300, unitPrice: 185, total: 55500, status: 'recebido', createdAt: daysAgo(15), expectedAt: daysAgo(10), receivedAt: daysAgo(10) },
    { id: 'pc-2007', number: 2007, supplierId: 'sup-papelao', itemId: 'colmeia', qty: 20000, unitPrice: 0.85, total: 17000, status: 'recebido', createdAt: daysAgo(20), expectedAt: daysAgo(16), receivedAt: daysAgo(16) },
    { id: 'pc-2012', number: 2012, supplierId: 'sup-plasticos', itemId: 'etiqueta', qty: 60, unitPrice: 24, total: 1440, status: 'recebido', createdAt: daysAgo(14), expectedAt: daysAgo(8), receivedAt: daysAgo(8) },
  ]

  // Notas fiscais de ENTRADA dos últimos ~60 dias: ligadas aos
  // recebimentos de matéria-prima/embalagem acima (mesmos itens, qtds e
  // datas), mais recebimentos do mês anterior e algumas que chegaram
  // e ainda aguardam o lançamento da entrada no estoque.
  // Números de NF, preços e quantidades são fictícios.
  const invoices: NotaFiscalEntrada[] = []
  let invSeq = 1
  let nfNumber = 128900
  const addInvoice = (
    supplierId: string, days: number,
    lines: [itemId: string, qty: number, unitPrice: number][],
    status: NotaFiscalEntrada['status'] = 'entrada_lancada',
    orderId: string | null = null,
  ) => {
    const invItems: InvoiceItem[] = lines.map(([itemId, qty, unitPrice]) => ({
      itemId, qty, unitPrice, total: Math.round(qty * unitPrice * 100) / 100,
    }))
    const arrivedAt = daysAgo(days, rnd(7, 16))
    invoices.push({
      id: `nf-${invSeq++}`,
      number: String(nfNumber -= rnd(37, 211)),
      supplierId, arrivedAt, items: invItems,
      total: Math.round(invItems.reduce((s, i) => s + i.total, 0) * 100) / 100,
      status, orderId,
      enteredAt: status === 'entrada_lancada' ? arrivedAt : null,
    })
  }
  // mês anterior (31–60 dias atrás)
  addInvoice('sup-mineradora', 52, [['areia', 300, 178]])
  addInvoice('sup-madeiras', 49, [['pallet', 500, 36.5]])
  addInvoice('sup-quimica', 47, [['barrilha', 60, 2320]])
  addInvoice('sup-papelao', 45, [['colmeia', 20000, 0.8], ['caixa12', 4000, 3.25]])
  addInvoice('sup-quimica', 44, [['calcario', 80, 405]])
  addInvoice('sup-papelao', 40, [['caixa12', 6000, 3.3], ['fita', 200, 8.2]])
  addInvoice('sup-mineradora', 38, [['areia', 300, 180]])
  addInvoice('sup-plasticos', 36, [['stretch', 120, 59]])
  addInvoice('sup-madeiras', 35, [['pallet', 500, 37]])
  addInvoice('sup-quimica', 33, [['barrilha', 60, 2350], ['feldspato', 40, 590]])
  addInvoice('sup-papelao', 31, [['colmeia', 20000, 0.82]])
  // últimos 30 dias — espelham os recebimentos lançados nas movimentações
  addInvoice('sup-mineradora', 24, [['areia', 300, 183]])
  addInvoice('sup-madeiras', 20, [['pallet', 500, 37.5]])
  addInvoice('sup-quimica', 18, [['barrilha', 60, 2375]])
  addInvoice('sup-papelao', 17, [['caixa-potes', 3500, 5.7]])
  addInvoice('sup-papelao', 16, [['colmeia', 20000, 0.85]], 'entrada_lancada', 'pc-2007')
  addInvoice('sup-quimica', 15, [['calcario', 80, 415]])
  addInvoice('sup-papelao', 14, [['colmeia-pratos', 8000, 1.55]])
  addInvoice('sup-plasticos', 13, [['stretch', 120, 61]])
  addInvoice('sup-quimica', 12, [['feldspato', 40, 605]])
  addInvoice('sup-papelao', 11, [['caixa6tacas', 4000, 4.1], ['fita', 300, 8.4]])
  addInvoice('sup-mineradora', 10, [['areia', 300, 185]], 'entrada_lancada', 'pc-2006')
  addInvoice('sup-papelao', 9, [['caixa12', 6000, 3.4]])
  addInvoice('sup-plasticos', 8, [['etiqueta', 60, 24]], 'entrada_lancada', 'pc-2012')
  addInvoice('sup-madeiras', 6, [['pallet', 400, 38]], 'entrada_lancada', 'pc-2009')
  // chegaram e ainda aguardam o lançamento da entrada
  addInvoice('sup-madeiras', 2, [['pallet', 300, 37.8]], 'aguardando_entrada')
  addInvoice('sup-quimica', 1, [['barrilha', 40, 2390]], 'aguardando_entrada')
  addInvoice('sup-papelao', 0, [['colmeia', 10000, 0.84], ['caixa-potes', 2000, 5.75]], 'aguardando_entrada')
  invoices.sort((a, b) => a.arrivedAt.localeCompare(b.arrivedAt))

  return { items, suppliers, movements, orders, invoices, nextOrderNumber: 2021, nextMovementId: mid, nextInvoiceSeq: invSeq }
}
