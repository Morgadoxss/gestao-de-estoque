import express from 'express'
import fs from 'fs'
import path from 'path'
import { buildSeed } from './seed'
import { MovementType, OrderStatus, StoreData } from '../shared/types'

const app = express()
app.use(express.json())
const PORT = Number(process.env.PORT || 3000)
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, '..', '..', 'data')
const DATA_FILE = path.join(DATA_DIR, 'store.json')

function loadStore(): StoreData {
  try {
    if (fs.existsSync(DATA_FILE)) {
      return JSON.parse(fs.readFileSync(DATA_FILE, 'utf8')) as StoreData
    }
  } catch { /* arquivo corrompido: volta pro seed */ }
  const seed = buildSeed()
  saveStore(seed)
  return seed
}
function saveStore(data: StoreData): void {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true })
    fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2))
  } catch { /* disco somente-leitura: segue em memória */ }
}
const store = loadStore()
const itemById = (id: string) => store.items.find((i) => i.id === id)

function applyMovement(itemId: string, type: MovementType, qty: number, reason: string, ref?: string) {
  const item = itemById(itemId)!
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
  res.json({ ok: true, items: store.items.length, movements: store.movements.length, orders: store.orders.length })
})

app.get('/api/meta', (_req, res) => {
  res.json({ items: store.items, suppliers: store.suppliers })
})

app.get('/api/dashboard', (_req, res) => {
  const now = new Date()
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).toISOString()
  const stockValue = store.items.reduce((s, i) => s + i.balance * i.avgCost, 0)
  const belowMin = store.items.filter((i) => i.balance < i.minStock)
  const monthOrders = store.orders.filter((o) => o.createdAt >= monthStart && o.status !== 'cancelado')
  const purchasesMonth = monthOrders.reduce((s, o) => s + o.total, 0)
  const monthMovs = store.movements.filter((m) => m.createdAt >= monthStart)
  const sumType = (types: MovementType[]) =>
    monthMovs.filter((m) => types.includes(m.type)).reduce((s, m) => {
      const item = itemById(m.itemId)
      return s + Math.abs(m.qty) * (item ? item.avgCost : 0)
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
    .sort((a, b) => b[1] - a[1]).slice(0, 5)
    .map(([itemId, qty]) => ({ item: itemById(itemId), qty }))
  const awaiting = store.orders.filter((o) => o.status === 'aguardando_entrega' || o.status === 'aprovado')
  res.json({
    stockValue: Math.round(stockValue),
    totalItems: store.items.length,
    belowMin: belowMin.map((i) => ({ ...i, missing: Math.round((i.minStock - i.balance) * 100) / 100 })),
    purchasesMonth: Math.round(purchasesMonth),
    purchasesMonthCount: monthOrders.length,
    entriesMonthValue: Math.round(sumType(['entrada'])),
    exitsMonthValue: Math.round(sumType(['saida_entrega', 'saida_ecommerce'])),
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
  const number = store.nextOrderNumber++
  const expected = expectedAt ? new Date(expectedAt).toISOString()
    : new Date(Date.now() + supplier.leadDays * 86400000).toISOString()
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
  order.status = status
  let item = itemById(order.itemId)!
  if (status === 'recebido') {
    order.receivedAt = new Date().toISOString()
    // custo médio ponderado com o preço da compra
    const newBalance = item.balance + order.qty
    if (newBalance > 0) {
      item.avgCost = Math.round(((item.balance * item.avgCost + order.qty * order.unitPrice) / newBalance) * 10000) / 10000
    }
    applyMovement(item.id, 'entrada', order.qty, 'Recebimento — pedido de compra', `PC-${order.number}`)
    item = itemById(order.itemId)!
  }
  saveStore(store)
  res.json({ order, item })
})

const distDir = path.join(__dirname, '..', '..', 'dist')
if (fs.existsSync(distDir)) {
  app.use(express.static(distDir))
  app.get('*', (_req, res) => res.sendFile(path.join(distDir, 'index.html')))
} else {
  app.get('/', (_req, res) => res.json({ ok: true, message: 'EstoqueCerto — API no ar. Faça o build do frontend para ver o site.' }))
}

app.listen(PORT, () => console.log(`EstoqueCerto rodando na porta ${PORT}`))
