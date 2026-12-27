import express from 'express'
import fs from 'fs'
import path from 'path'
import { buildSeed } from './seed'
import { InvoiceItem, MovementType, NotaFiscalEntrada, OrderStatus, StoreData } from '../shared/types'
import {
  buildCsvDocument,
  checkInvoiceEnterConflict,
  checkOrderReceiveConflict,
  parseExpectedAt,
} from '../shared/inventoryRules'

const app = express()
app.use(express.json({ limit: '1mb' }))
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader('X-Frame-Options', 'SAMEORIGIN')
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin')
  next()
})
const PORT = Number(process.env.PORT || 3000)
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, '..', '..', 'data')
const DATA_FILE = path.join(DATA_DIR, 'store.json')

function loadStore(): StoreData {
  try {
    if (fs.existsSync(DATA_FILE)) {
      const data = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8')) as StoreData
      // dados salvos antes do módulo de notas fiscais
      if (!Array.isArray(data.invoices)) data.invoices = []
      if (!data.nextInvoiceSeq) data.nextInvoiceSeq = data.invoices.length + 1
      return data
    }
  } catch { /* arquivo corrompido: volta pro seed */ }
  const seed = buildSeed()
  saveStore(seed)
  return seed
}
function saveStore(data: StoreData): void {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true })
    const tmpFile = `${DATA_FILE}.${process.pid}.${Date.now()}.tmp`
    fs.writeFileSync(tmpFile, JSON.stringify(data, null, 2))
    fs.renameSync(tmpFile, DATA_FILE)
  } catch { /* disco somente-leitura: segue em memória */ }
}
const store = loadStore()
const itemById = (id: string) => store.items.find((i) => i.id === id)

function applyMovement(itemId: string, type: MovementType, qty: number, reason: string, ref?: string) {
  const item = itemById(itemId)
  if (!item) throw new Error(`Item não encontrado: ${itemId}`)
  const delta = type === 'entrada' ? qty : type === 'ajuste' ? qty : -qty
  item.balance = Math.round((item.balance + delta) * 100) / 100
  const mov = {
    id: `mov-${store.nextMovementId++}`,
    itemId, type, qty, reason, ref,
    createdAt: new Date().toISOString(),
  }
  store.movements.push(mov)
  return mov
}

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true, items: store.items.length, movements: store.movements.length,
    orders: store.orders.length, invoices: store.invoices.length,
    invoicesAwaiting: store.invoices.filter((i) => i.status === 'aguardando_entrada').length,
  })
})

app.get('/api/meta', (_req, res) => {
  res.json({ items: store.items, suppliers: store.suppliers })
})

// Levantamento de notas fiscais de entrada num período (pela data de chegada)
function invoiceSummary(fromIso: string, toIso: string) {
  const list = store.invoices.filter((i) => i.arrivedAt >= fromIso && i.arrivedAt < toIso)
  const entered = list.filter((i) => i.status === 'entrada_lancada')
  return {
    list,
    arrived: list.length,
    entered: entered.length,
    awaiting: list.length - entered.length,
    enteredValue: Math.round(entered.reduce((s, i) => s + i.total, 0)),
    arrivedValue: Math.round(list.reduce((s, i) => s + i.total, 0)),
  }
}
function enrichInvoice(inv: NotaFiscalEntrada) {
  const order = inv.orderId ? store.orders.find((o) => o.id === inv.orderId) : null
  return {
    ...inv,
    supplierName: store.suppliers.find((s) => s.id === inv.supplierId)?.name || inv.supplierId,
    orderNumber: order ? order.number : null,
    items: inv.items.map((line) => ({
      ...line,
      itemName: itemById(line.itemId)?.name || line.itemId,
      unit: itemById(line.itemId)?.unit || '',
    })),
  }
}

app.get('/api/dashboard', (_req, res) => {
  const now = new Date()
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).toISOString()
  const stockValue = store.items.reduce((s, i) => s + i.balance * i.avgCost, 0)
  const belowMin = store.items.filter((i) => i.balance < i.minStock)
  const monthOrders = store.orders.filter((o) => o.createdAt >= monthStart && o.status !== 'cancelado')
  const purchasesMonth = monthOrders.reduce((s, o) => s + o.total, 0)
  const monthMovs = store.movements.filter((m) => m.createdAt >= monthStart)
  // variação dos KPIs: últimos 14 dias (janela do gráfico) vs 14 dias anteriores
  const start14 = new Date(now.getTime() - 14 * 86400000).toISOString()
  const start28 = new Date(now.getTime() - 28 * 86400000).toISOString()
  const last14Movs = store.movements.filter((m) => m.createdAt >= start14)
  const prev14Movs = store.movements.filter((m) => m.createdAt >= start28 && m.createdAt < start14)
  const last14Orders = store.orders.filter((o) => o.createdAt >= start14 && o.status !== 'cancelado')
  const prev14Orders = store.orders.filter(
    (o) => o.createdAt >= start28 && o.createdAt < start14 && o.status !== 'cancelado')
  const sumType = (movs: typeof store.movements, types: MovementType[]) =>
    movs.filter((m) => types.includes(m.type)).reduce((s, m) => {
      const item = itemById(m.itemId)
      return s + Math.abs(m.qty) * (item ? item.avgCost : 0)
    }, 0)
  // variação líquida de valor (entrada +, saída −, ajuste com sinal) num conjunto de movimentos
  const netValue = (movs: typeof store.movements) =>
    movs.reduce((s, m) => {
      const item = itemById(m.itemId)
      const delta = m.type === 'entrada' ? m.qty : m.type === 'ajuste' ? m.qty : -m.qty
      return s + delta * (item ? item.avgCost : 0)
    }, 0)
  // gráfico: entradas x saídas (em R$) dos últimos 14 dias
  const chart: { date: string; entradas: number; saidas: number }[] = []
  for (let d = 13; d >= 0; d--) {
    const day = new Date(now); day.setDate(day.getDate() - d)
    const key = day.toISOString().slice(0, 10)
    let entradas = 0, saidas = 0
    for (const m of store.movements) {
      if (m.createdAt.slice(0, 10) !== key) continue
      const item = itemById(m.itemId)
      const value = Math.abs(m.qty) * (item ? item.avgCost : 0)
      if (m.type === 'entrada') entradas += value
      else if (m.type !== 'ajuste') saidas += value
    }
    chart.push({ date: key, entradas: Math.round(entradas), saidas: Math.round(saidas) })
  }
  const movedCount = new Map<string, number>()
  for (const m of monthMovs) movedCount.set(m.itemId, (movedCount.get(m.itemId) || 0) + Math.abs(m.qty))
  const topItems = [...movedCount.entries()]
    .sort((a, b) => b[1] - a[1]).slice(0, 6)
    .map(([itemId, qty]) => ({ item: itemById(itemId), qty: Math.round(qty * 100) / 100 }))
  const awaiting = store.orders.filter((o) => o.status === 'aguardando_entrega' || o.status === 'aprovado')
  const invMonth = invoiceSummary(monthStart, new Date(now.getFullYear(), now.getMonth() + 1, 1).toISOString())
  // --- séries p/ os gráficos estilo Power BI (campos novos, compatível) ---
  const byCategory = new Map<string, { category: string; value: number; items: number }>()
  for (const i of store.items) {
    const row = byCategory.get(i.category) || { category: i.category, value: 0, items: 0 }
    row.value += i.balance * i.avgCost
    row.items += 1
    byCategory.set(i.category, row)
  }
  const stockByCategory = [...byCategory.values()]
    .map((r) => ({ ...r, value: Math.round(r.value) }))
    .sort((a, b) => b.value - a.value)
  const since30 = new Date(Date.now() - 30 * 86400000).toISOString()
  const bySupplier = new Map<string, { supplierId: string; supplierName: string; total: number; count: number }>()
  for (const o of store.orders) {
    if (o.createdAt < since30 || o.status === 'cancelado') continue
    const row = bySupplier.get(o.supplierId) || {
      supplierId: o.supplierId,
      supplierName: store.suppliers.find((s) => s.id === o.supplierId)?.name || o.supplierId,
      total: 0, count: 0,
    }
    row.total += o.total
    row.count += 1
    bySupplier.set(o.supplierId, row)
  }
  const purchasesBySupplier = [...bySupplier.values()]
    .map((r) => ({ ...r, total: Math.round(r.total) }))
    .sort((a, b) => b.total - a.total)
  // compras por dia nos mesmos 14 dias do gráfico (sparkline do KPI)
  const purchasesDaily = chart.map((c) => Math.round(
    store.orders
      .filter((o) => o.status !== 'cancelado' && o.createdAt.slice(0, 10) === c.date)
      .reduce((s, o) => s + o.total, 0)))
  // séries diárias dos últimos 30 dias p/ os segmentadores do relatório
  // (categoria / tipo de movimentação / período) filtrarem os visuais no front
  const movDaily: { date: string; itemId: string; category: string; type: MovementType; qty: number; value: number }[] = []
  for (const m of store.movements) {
    if (m.createdAt < since30 || m.type === 'ajuste') continue
    const item = itemById(m.itemId)
    if (!item) continue
    movDaily.push({
      date: m.createdAt.slice(0, 10), itemId: m.itemId, category: item.category,
      type: m.type, qty: Math.abs(m.qty),
      value: Math.round(Math.abs(m.qty) * item.avgCost),
    })
  }
  const ordersDaily: { date: string; category: string; supplierName: string; total: number; count: number }[] = []
  const ordersDailyMap = new Map<string, { date: string; category: string; supplierName: string; total: number; count: number }>()
  for (const o of store.orders) {
    if (o.createdAt < since30 || o.status === 'cancelado') continue
    const category = itemById(o.itemId)?.category || 'Outros'
    const supplierName = store.suppliers.find((s) => s.id === o.supplierId)?.name || o.supplierId
    const key = `${o.createdAt.slice(0, 10)}|${category}|${supplierName}`
    const row = ordersDailyMap.get(key) || { date: o.createdAt.slice(0, 10), category, supplierName, total: 0, count: 0 }
    row.total += o.total
    row.count += 1
    ordersDailyMap.set(key, row)
  }
  ordersDaily.push(...[...ordersDailyMap.values()].map((r) => ({ ...r, total: Math.round(r.total) })))
  res.json({
    invoicesMonth: {
      arrived: invMonth.arrived, entered: invMonth.entered,
      awaiting: invMonth.awaiting, enteredValue: invMonth.enteredValue,
    },
    stockValue: Math.round(stockValue),
    totalItems: store.items.length,
    belowMin: belowMin.map((i) => ({ ...i, missing: Math.round((i.minStock - i.balance) * 100) / 100 })),
    purchasesMonth: Math.round(purchasesMonth),
    purchasesMonthCount: monthOrders.length,
    entriesMonthValue: Math.round(sumType(monthMovs, ['entrada'])),
    exitsMonthValue: Math.round(sumType(monthMovs, ['saida_entrega', 'saida_ecommerce'])),
    // variação dos KPI cards: últimos 14 dias vs 14 dias anteriores
    // (estoque: valor atual vs valor de 14 dias atrás)
    current14: {
      purchases: Math.round(last14Orders.reduce((s, o) => s + o.total, 0)),
      entriesValue: Math.round(sumType(last14Movs, ['entrada'])),
      exitsValue: Math.round(sumType(last14Movs, ['saida_entrega', 'saida_ecommerce'])),
    },
    previous: {
      purchases: Math.round(prev14Orders.reduce((s, o) => s + o.total, 0)),
      purchasesCount: prev14Orders.length,
      entriesValue: Math.round(sumType(prev14Movs, ['entrada'])),
      exitsValue: Math.round(sumType(prev14Movs, ['saida_entrega', 'saida_ecommerce'])),
      stockValue: Math.round(stockValue - netValue(last14Movs)),
    },
    stockByCategory, purchasesBySupplier, purchasesDaily,
    movDaily, ordersDaily,
    chart, topItems, awaitingOrders: awaiting,
  })
})

app.get('/api/items', (req, res) => {
  const search = String(req.query.search || '').toLowerCase()
  const category = String(req.query.category || '')
  const onlyBelow = req.query.belowMin === '1'
  const items = store.items.filter((i) =>
    (!search || i.name.toLowerCase().includes(search) || i.code.toLowerCase().includes(search)) &&
    (!category || i.category === category) &&
    (!onlyBelow || i.balance < i.minStock)
  ).map((i) => ({ ...i, stockValue: Math.round(i.balance * i.avgCost), belowMin: i.balance < i.minStock }))
  res.json({ items })
})

app.get('/api/movements', (req, res) => {
  const type = String(req.query.type || '')
  const itemId = String(req.query.itemId || '')
  const days = Number(req.query.days || 0)
  const since = days > 0 ? new Date(Date.now() - days * 86400000).toISOString() : ''
  const movements = [...store.movements]
    .filter((m) => (!type || m.type === type) && (!itemId || m.itemId === itemId) && (!since || m.createdAt >= since))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, 300)
    .map((m) => ({ ...m, itemName: itemById(m.itemId)?.name || m.itemId, unit: itemById(m.itemId)?.unit || '' }))
  res.json({ movements })
})

app.post('/api/movements', (req, res) => {
  const { itemId, type, qty, reason } = req.body || {}
  const item = itemById(String(itemId || ''))
  if (!item) return res.status(400).json({ error: 'Item não encontrado.' })
  const validTypes: MovementType[] = ['entrada', 'saida_entrega', 'saida_ecommerce', 'ajuste']
  if (!validTypes.includes(type)) return res.status(400).json({ error: 'Tipo de movimentação inválido.' })
  const q = Number(qty)
  if (!Number.isFinite(q) || q === 0) return res.status(400).json({ error: 'Informe uma quantidade válida (diferente de zero).' })
  if (type !== 'ajuste' && q < 0) return res.status(400).json({ error: 'Quantidade deve ser positiva; só ajuste aceita sinal.' })
  if ((type === 'saida_entrega' || type === 'saida_ecommerce') && q > item.balance) {
    return res.status(400).json({ error: `Saída maior que o saldo: ${item.name} tem ${item.balance} ${item.unit} em estoque.` })
  }
  if (type === 'ajuste' && item.balance + q < 0) {
    return res.status(400).json({ error: `Ajuste deixaria o saldo negativo: saldo atual é ${item.balance} ${item.unit}.` })
  }
  const mov = applyMovement(item.id, type, q, String(reason || 'Movimentação manual'))
  saveStore(store)
  res.status(201).json({ movement: mov, item })
})

app.get('/api/orders', (req, res) => {
  const status = String(req.query.status || '')
  const orders = [...store.orders]
    .filter((o) => !status || o.status === status)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .map((o) => ({
      ...o,
      itemName: itemById(o.itemId)?.name || o.itemId,
      unit: itemById(o.itemId)?.unit || '',
      supplierName: store.suppliers.find((s) => s.id === o.supplierId)?.name || o.supplierId,
    }))
  res.json({ orders, suppliers: store.suppliers })
})

app.post('/api/orders', (req, res) => {
  const { supplierId, itemId, qty, unitPrice, expectedAt } = req.body || {}
  const item = itemById(String(itemId || ''))
  const supplier = store.suppliers.find((s) => s.id === supplierId)
  if (!item) return res.status(400).json({ error: 'Item não encontrado.' })
  if (!supplier) return res.status(400).json({ error: 'Fornecedor não encontrado.' })
  const q = Number(qty), price = Number(unitPrice)
  if (!Number.isFinite(q) || q <= 0) return res.status(400).json({ error: 'Quantidade do pedido deve ser maior que zero.' })
  if (!Number.isFinite(price) || price < 0) return res.status(400).json({ error: 'Preço unitário inválido.' })
  const expectedParsed = parseExpectedAt(expectedAt, supplier.leadDays)
  if (!expectedParsed.ok) return res.status(400).json({ error: expectedParsed.error })
  const number = store.nextOrderNumber++
  const expected = expectedParsed.iso
  const order = {
    id: `pc-${number}`, number, supplierId: supplier.id, itemId: item.id,
    qty: q, unitPrice: price, total: Math.round(q * price * 100) / 100,
    status: 'pendente' as OrderStatus,
    createdAt: new Date().toISOString(), expectedAt: expected, receivedAt: null,
  }
  store.orders.push(order)
  saveStore(store)
  res.status(201).json({ order })
})

app.patch('/api/orders/:id/status', (req, res) => {
  const order = store.orders.find((o) => o.id === req.params.id)
  if (!order) return res.status(404).json({ error: 'Pedido não encontrado.' })
  const status = req.body?.status as OrderStatus
  const valid: OrderStatus[] = ['pendente', 'aprovado', 'aguardando_entrega', 'recebido', 'cancelado']
  if (!valid.includes(status)) return res.status(400).json({ error: 'Status inválido.' })
  if (order.status === 'recebido') return res.status(400).json({ error: 'Pedido já recebido não muda de status (estoque já entrou).' })
  if (order.status === 'cancelado') return res.status(400).json({ error: 'Pedido cancelado não muda de status.' })
  let item = itemById(order.itemId)
  if (!item) return res.status(400).json({ error: 'Item do pedido não encontrado.' })
  if (status === 'recebido') {
    const conflict = checkOrderReceiveConflict(order, store.invoices)
    if (conflict) return res.status(400).json({ error: conflict })
    order.status = status
    order.receivedAt = new Date().toISOString()
    // custo médio ponderado com o preço da compra
    const newBalance = item.balance + order.qty
    if (newBalance > 0) {
      item.avgCost = Math.round(((item.balance * item.avgCost + order.qty * order.unitPrice) / newBalance) * 10000) / 10000
    }
    applyMovement(item.id, 'entrada', order.qty, 'Recebimento — pedido de compra', `PC-${order.number}`)
    item = itemById(order.itemId) || item
  } else {
    order.status = status
  }
  saveStore(store)
  res.json({ order, item })
})

// ---- Notas fiscais de entrada: levantamento do setor (só entrada) ----
app.get('/api/invoices', (req, res) => {
  const now = new Date()
  const period = String(req.query.period || 'month')
  let from: Date, to: Date
  if (period === 'week') {
    // semana atual, segunda a domingo
    from = new Date(now.getFullYear(), now.getMonth(), now.getDate())
    from.setDate(from.getDate() - ((from.getDay() + 6) % 7))
    to = new Date(from); to.setDate(to.getDate() + 7)
  } else if (period === 'custom') {
    from = new Date(String(req.query.from || ''))
    to = new Date(String(req.query.to || ''))
    if (isNaN(from.getTime()) || isNaN(to.getTime()) || to < from) {
      return res.status(400).json({ error: 'Período inválido: informe data inicial e final.' })
    }
    to.setDate(to.getDate() + 1) // inclui o dia final inteiro
  } else {
    from = new Date(now.getFullYear(), now.getMonth(), 1)
    to = new Date(now.getFullYear(), now.getMonth() + 1, 1)
  }
  const summary = invoiceSummary(from.toISOString(), to.toISOString())
  // quanto chegou de cada produto no período
  const byProductMap = new Map<string, { itemId: string; qty: number; enteredQty: number; invoiceCount: number; value: number }>()
  for (const inv of summary.list) {
    for (const line of inv.items) {
      const row = byProductMap.get(line.itemId) || { itemId: line.itemId, qty: 0, enteredQty: 0, invoiceCount: 0, value: 0 }
      row.qty += line.qty
      if (inv.status === 'entrada_lancada') row.enteredQty += line.qty
      row.invoiceCount += 1
      row.value += line.total
      byProductMap.set(line.itemId, row)
    }
  }
  const byProduct = [...byProductMap.values()]
    .sort((a, b) => b.value - a.value)
    .map((row) => ({
      ...row,
      qty: Math.round(row.qty * 100) / 100,
      enteredQty: Math.round(row.enteredQty * 100) / 100,
      value: Math.round(row.value),
      itemName: itemById(row.itemId)?.name || row.itemId,
      unit: itemById(row.itemId)?.unit || '',
    }))
  // gráfico: NFs que chegaram por semana (últimas 8 semanas)
  const weekly: { weekStart: string; arrived: number; entered: number; value: number }[] = []
  const thisMonday = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  thisMonday.setDate(thisMonday.getDate() - ((thisMonday.getDay() + 6) % 7))
  for (let w = 7; w >= 0; w--) {
    const start = new Date(thisMonday); start.setDate(start.getDate() - w * 7)
    const end = new Date(start); end.setDate(end.getDate() + 7)
    const s = invoiceSummary(start.toISOString(), end.toISOString())
    weekly.push({ weekStart: start.toISOString(), arrived: s.arrived, entered: s.entered, value: s.enteredValue })
  }
  res.json({
    period, from: from.toISOString(), to: to.toISOString(),
    summary: {
      arrived: summary.arrived, entered: summary.entered, awaiting: summary.awaiting,
      enteredValue: summary.enteredValue, arrivedValue: summary.arrivedValue,
    },
    byProduct, weekly,
    invoices: [...summary.list].sort((a, b) => b.arrivedAt.localeCompare(a.arrivedAt)).map(enrichInvoice),
  })
})

app.post('/api/invoices', (req, res) => {
  const { number, supplierId, arrivedAt, orderId, items } = req.body || {}
  const supplier = store.suppliers.find((s) => s.id === supplierId)
  if (!supplier) return res.status(400).json({ error: 'Fornecedor não encontrado.' })
  const nfNumber = String(number || '').trim()
  if (!nfNumber) return res.status(400).json({ error: 'Informe o número da nota fiscal.' })
  if (store.invoices.some((i) => i.supplierId === supplier.id && i.number === nfNumber)) {
    return res.status(400).json({ error: `NF ${nfNumber} desse fornecedor já foi registrada.` })
  }
  if (!Array.isArray(items) || items.length === 0) {
    return res.status(400).json({ error: 'Informe ao menos um item da nota fiscal.' })
  }
  const lines: InvoiceItem[] = []
  for (const raw of items) {
    const item = itemById(String(raw?.itemId || ''))
    if (!item) return res.status(400).json({ error: 'Item da NF não encontrado.' })
    const qty = Number(raw.qty), unitPrice = Number(raw.unitPrice)
    if (!Number.isFinite(qty) || qty <= 0) return res.status(400).json({ error: `Quantidade inválida para ${item.name}.` })
    if (!Number.isFinite(unitPrice) || unitPrice < 0) return res.status(400).json({ error: `Valor unitário inválido para ${item.name}.` })
    lines.push({ itemId: item.id, qty, unitPrice, total: Math.round(qty * unitPrice * 100) / 100 })
  }
  let linkedOrder = null
  if (orderId) {
    linkedOrder = store.orders.find((o) => o.id === orderId) || null
    if (!linkedOrder) return res.status(400).json({ error: 'Pedido de compra vinculado não encontrado.' })
  }
  const arrived = arrivedAt ? new Date(arrivedAt) : new Date()
  if (isNaN(arrived.getTime())) return res.status(400).json({ error: 'Data de chegada inválida.' })
  const invoice: NotaFiscalEntrada = {
    id: `nf-${store.nextInvoiceSeq++}`,
    number: nfNumber, supplierId: supplier.id,
    arrivedAt: arrived.toISOString(), items: lines,
    total: Math.round(lines.reduce((s, i) => s + i.total, 0) * 100) / 100,
    status: 'aguardando_entrada',
    orderId: linkedOrder ? linkedOrder.id : null,
    enteredAt: null,
  }
  store.invoices.push(invoice)
  saveStore(store)
  res.status(201).json({ invoice: enrichInvoice(invoice) })
})

app.post('/api/invoices/:id/enter', (req, res) => {
  const invoice = store.invoices.find((i) => i.id === req.params.id)
  if (!invoice) return res.status(404).json({ error: 'Nota fiscal não encontrada.' })
  if (invoice.status === 'entrada_lancada') {
    return res.status(400).json({ error: `NF ${invoice.number} já teve a entrada lançada — não dá pra lançar duas vezes.` })
  }
  const conflict = checkInvoiceEnterConflict(invoice, store.orders)
  if (conflict) {
    return res.status(400).json({ error: conflict })
  }
  for (const line of invoice.items) {
    if (!itemById(line.itemId)) {
      return res.status(400).json({ error: `Item da NF não encontrado: ${line.itemId}.` })
    }
  }
  const balances: { itemName: string; balance: number; unit: string }[] = []
  for (const line of invoice.items) {
    const item = itemById(line.itemId)!
    // custo médio ponderado com o valor da NF, igual ao recebimento de pedido
    const newBalance = item.balance + line.qty
    if (newBalance > 0) {
      item.avgCost = Math.round(((item.balance * item.avgCost + line.qty * line.unitPrice) / newBalance) * 10000) / 10000
    }
    applyMovement(item.id, 'entrada', line.qty, 'Entrada — nota fiscal de entrada', `NF ${invoice.number}`)
    balances.push({ itemName: item.name, balance: item.balance, unit: item.unit })
  }
  invoice.status = 'entrada_lancada'
  invoice.enteredAt = new Date().toISOString()
  // pedido vinculado ainda aberto: a NF comprova o recebimento dele
  let order = invoice.orderId ? store.orders.find((o) => o.id === invoice.orderId) : null
  if (order && order.status !== 'recebido' && order.status !== 'cancelado') {
    order.status = 'recebido'
    order.receivedAt = invoice.enteredAt
  }
  saveStore(store)
  res.json({ invoice: enrichInvoice(invoice), balances, orderNumber: order ? order.number : null })
})

app.get('/api/export/items.csv', (_req, res) => {
  const csv = buildCsvDocument(
    ['Código', 'Item', 'Categoria', 'Unidade', 'Saldo', 'Estoque mínimo', 'Custo médio (R$)', 'Valor total (R$)'],
    store.items.map((i) => [
      i.code,
      i.name,
      i.category,
      i.unit,
      i.balance,
      i.minStock,
      i.avgCost.toFixed(4).replace('.', ','),
      (i.balance * i.avgCost).toFixed(2).replace('.', ','),
    ]),
  )
  res.setHeader('Content-Type', 'text/csv; charset=utf-8')
  res.setHeader('Content-Disposition', 'attachment; filename="estoque-itens.csv"')
  res.send(csv)
})

app.get('/api/export/movements.csv', (_req, res) => {
  const csv = buildCsvDocument(
    ['Data', 'Tipo', 'Item', 'Quantidade', 'Unidade', 'Motivo', 'Referência'],
    [...store.movements]
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map((m) => {
        const item = itemById(m.itemId)
        return [
          m.createdAt,
          m.type,
          item?.name || m.itemId,
          m.qty,
          item?.unit || '',
          m.reason,
          m.ref || '',
        ]
      }),
  )
  res.setHeader('Content-Type', 'text/csv; charset=utf-8')
  res.setHeader('Content-Disposition', 'attachment; filename="estoque-movimentacoes.csv"')
  res.send(csv)
})

const distDir = path.join(__dirname, '..', '..', 'dist')
if (fs.existsSync(distDir)) {
  app.use(express.static(distDir))
  app.get('*', (_req, res) => res.sendFile(path.join(distDir, 'index.html')))
} else {
  app.get('/', (_req, res) => res.json({ ok: true, message: 'Gestão de Estoque — API no ar. Faça o build do frontend para ver o site.' }))
}

app.listen(PORT, () => console.log(`Gestão de Estoque rodando na porta ${PORT}`))
