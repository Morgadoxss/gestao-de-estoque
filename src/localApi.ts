import {
  InvoiceItem,
  MovementType,
  NotaFiscalEntrada,
  OrderStatus,
  StoreData,
} from '../shared/types'
import { buildSeed } from '../server/seed'
import {
  checkInvoiceEnterConflict,
  checkOrderReceiveConflict,
  parseExpectedAt,
} from '../shared/inventoryRules'

const STORAGE_KEY = 'gestao_estoque_pages_v1'

let memoryStore: StoreData | null = null

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T
}

function saveStore(data: StoreData): void {
  memoryStore = data
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data))
  } catch {
    // armazenamento indisponível/cheio: mantém em memória
  }
}

function loadStore(): StoreData {
  if (memoryStore) return memoryStore
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (raw) {
      const data = JSON.parse(raw) as StoreData
      if (
        data &&
        Array.isArray(data.items) &&
        Array.isArray(data.suppliers) &&
        Array.isArray(data.movements) &&
        Array.isArray(data.orders)
      ) {
        if (!Array.isArray(data.invoices)) data.invoices = []
        if (!data.nextInvoiceSeq) data.nextInvoiceSeq = data.invoices.length + 1
        memoryStore = data
        return data
      }
    }
  } catch {
    // localStorage corrompido: volta pro seed
  }
  const seed = buildSeed()
  saveStore(seed)
  return seed
}

function parseParams(params = ''): URLSearchParams {
  return new URLSearchParams(params.replace(/^\?/, ''))
}

function itemById(store: StoreData, id: string) {
  return store.items.find((i) => i.id === id)
}

function applyMovement(
  store: StoreData,
  itemId: string,
  type: MovementType,
  qty: number,
  reason: string,
  ref?: string,
) {
  const item = itemById(store, itemId)!
  const delta = type === 'entrada' ? qty : type === 'ajuste' ? qty : -qty
  item.balance = Math.round((item.balance + delta) * 100) / 100
  const mov = {
    id: `mov-${store.nextMovementId++}`,
    itemId,
    type,
    qty,
    reason,
    ref,
    createdAt: new Date().toISOString(),
  }
  store.movements.push(mov)
  return mov
}

function invoiceSummary(store: StoreData, fromIso: string, toIso: string) {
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

function enrichInvoice(store: StoreData, inv: NotaFiscalEntrada) {
  const order = inv.orderId ? store.orders.find((o) => o.id === inv.orderId) : null
  return {
    ...inv,
    supplierName: store.suppliers.find((s) => s.id === inv.supplierId)?.name || inv.supplierId,
    orderNumber: order ? order.number : null,
    items: inv.items.map((line) => ({
      ...line,
      itemName: itemById(store, line.itemId)?.name || line.itemId,
      unit: itemById(store, line.itemId)?.unit || '',
    })),
  }
}

export const localApi = {
  async health() {
    const store = loadStore()
    return {
      ok: true,
      items: store.items.length,
      movements: store.movements.length,
      orders: store.orders.length,
      invoices: store.invoices.length,
      invoicesAwaiting: store.invoices.filter((i) => i.status === 'aguardando_entrada').length,
    }
  },

  async meta() {
    const store = loadStore()
    return clone({ items: store.items, suppliers: store.suppliers })
  },

  async dashboard() {
    const store = loadStore()
    const now = new Date()
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).toISOString()
    const stockValue = store.items.reduce((s, i) => s + i.balance * i.avgCost, 0)
    const belowMin = store.items.filter((i) => i.balance < i.minStock)
    const monthOrders = store.orders.filter(
      (o) => o.createdAt >= monthStart && o.status !== 'cancelado',
    )
    const purchasesMonth = monthOrders.reduce((s, o) => s + o.total, 0)
    const monthMovs = store.movements.filter((m) => m.createdAt >= monthStart)
    const start14 = new Date(now.getTime() - 14 * 86400000).toISOString()
    const start28 = new Date(now.getTime() - 28 * 86400000).toISOString()
    const last14Movs = store.movements.filter((m) => m.createdAt >= start14)
    const prev14Movs = store.movements.filter((m) => m.createdAt >= start28 && m.createdAt < start14)
    const last14Orders = store.orders.filter(
      (o) => o.createdAt >= start14 && o.status !== 'cancelado',
    )
    const prev14Orders = store.orders.filter(
      (o) => o.createdAt >= start28 && o.createdAt < start14 && o.status !== 'cancelado',
    )
    const sumType = (movs: typeof store.movements, types: MovementType[]) =>
      movs
        .filter((m) => types.includes(m.type))
        .reduce((s, m) => {
          const item = itemById(store, m.itemId)
          return s + Math.abs(m.qty) * (item ? item.avgCost : 0)
        }, 0)
    const netValue = (movs: typeof store.movements) =>
      movs.reduce((s, m) => {
        const item = itemById(store, m.itemId)
        const delta = m.type === 'entrada' ? m.qty : m.type === 'ajuste' ? m.qty : -m.qty
        return s + delta * (item ? item.avgCost : 0)
      }, 0)
    const chart: { date: string; entradas: number; saidas: number }[] = []
    for (let d = 13; d >= 0; d--) {
      const day = new Date(now)
      day.setDate(day.getDate() - d)
      const key = day.toISOString().slice(0, 10)
      let entradas = 0
      let saidas = 0
      for (const m of store.movements) {
        if (m.createdAt.slice(0, 10) !== key) continue
        const item = itemById(store, m.itemId)
        const value = Math.abs(m.qty) * (item ? item.avgCost : 0)
        if (m.type === 'entrada') entradas += value
        else if (m.type !== 'ajuste') saidas += value
      }
      chart.push({ date: key, entradas: Math.round(entradas), saidas: Math.round(saidas) })
    }
    const movedCount = new Map<string, number>()
    for (const m of monthMovs) {
      movedCount.set(m.itemId, (movedCount.get(m.itemId) || 0) + Math.abs(m.qty))
    }
    const topItems = [...movedCount.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([itemId, qty]) => ({
        item: itemById(store, itemId),
        qty: Math.round(qty * 100) / 100,
      }))
    const awaiting = store.orders.filter(
      (o) => o.status === 'aguardando_entrega' || o.status === 'aprovado',
    )
    const invMonth = invoiceSummary(
      store,
      monthStart,
      new Date(now.getFullYear(), now.getMonth() + 1, 1).toISOString(),
    )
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
    const bySupplier = new Map<
      string,
      { supplierId: string; supplierName: string; total: number; count: number }
    >()
    for (const o of store.orders) {
      if (o.createdAt < since30 || o.status === 'cancelado') continue
      const row = bySupplier.get(o.supplierId) || {
        supplierId: o.supplierId,
        supplierName: store.suppliers.find((s) => s.id === o.supplierId)?.name || o.supplierId,
        total: 0,
        count: 0,
      }
      row.total += o.total
      row.count += 1
      bySupplier.set(o.supplierId, row)
    }
    const purchasesBySupplier = [...bySupplier.values()]
      .map((r) => ({ ...r, total: Math.round(r.total) }))
      .sort((a, b) => b.total - a.total)
    const purchasesDaily = chart.map((c) =>
      Math.round(
        store.orders
          .filter((o) => o.status !== 'cancelado' && o.createdAt.slice(0, 10) === c.date)
          .reduce((s, o) => s + o.total, 0),
      ),
    )
    const movDaily: {
      date: string
      itemId: string
      category: string
      type: MovementType
      qty: number
      value: number
    }[] = []
    for (const m of store.movements) {
      if (m.createdAt < since30 || m.type === 'ajuste') continue
      const item = itemById(store, m.itemId)
      if (!item) continue
      movDaily.push({
        date: m.createdAt.slice(0, 10),
        itemId: m.itemId,
        category: item.category,
        type: m.type,
        qty: Math.abs(m.qty),
        value: Math.round(Math.abs(m.qty) * item.avgCost),
      })
    }
    const ordersDailyMap = new Map<
      string,
      { date: string; category: string; supplierName: string; total: number; count: number }
    >()
    for (const o of store.orders) {
      if (o.createdAt < since30 || o.status === 'cancelado') continue
      const category = itemById(store, o.itemId)?.category || 'Outros'
      const supplierName =
        store.suppliers.find((s) => s.id === o.supplierId)?.name || o.supplierId
      const key = `${o.createdAt.slice(0, 10)}|${category}|${supplierName}`
      const row = ordersDailyMap.get(key) || {
        date: o.createdAt.slice(0, 10),
        category,
        supplierName,
        total: 0,
        count: 0,
      }
      row.total += o.total
      row.count += 1
      ordersDailyMap.set(key, row)
    }
    const ordersDaily = [...ordersDailyMap.values()].map((r) => ({
      ...r,
      total: Math.round(r.total),
    }))
    return clone({
      invoicesMonth: {
        arrived: invMonth.arrived,
        entered: invMonth.entered,
        awaiting: invMonth.awaiting,
        enteredValue: invMonth.enteredValue,
      },
      stockValue: Math.round(stockValue),
      totalItems: store.items.length,
      belowMin: belowMin.map((i) => ({
        ...i,
        missing: Math.round((i.minStock - i.balance) * 100) / 100,
      })),
      purchasesMonth: Math.round(purchasesMonth),
      purchasesMonthCount: monthOrders.length,
      entriesMonthValue: Math.round(sumType(monthMovs, ['entrada'])),
      exitsMonthValue: Math.round(sumType(monthMovs, ['saida_entrega', 'saida_ecommerce'])),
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
      stockByCategory,
      purchasesBySupplier,
      purchasesDaily,
      movDaily,
      ordersDaily,
      chart,
      topItems,
      awaitingOrders: awaiting,
    })
  },

  async items(params = '') {
    const store = loadStore()
    const qs = parseParams(params)
    const search = String(qs.get('search') || '').toLowerCase()
    const category = String(qs.get('category') || '')
    const onlyBelow = qs.get('belowMin') === '1'
    const items = store.items
      .filter(
        (i) =>
          (!search ||
            i.name.toLowerCase().includes(search) ||
            i.code.toLowerCase().includes(search)) &&
          (!category || i.category === category) &&
          (!onlyBelow || i.balance < i.minStock),
      )
      .map((i) => ({
        ...i,
        stockValue: Math.round(i.balance * i.avgCost),
        belowMin: i.balance < i.minStock,
      }))
    return clone({ items })
  },

  async movements(params = '') {
    const store = loadStore()
    const qs = parseParams(params)
    const type = String(qs.get('type') || '')
    const itemId = String(qs.get('itemId') || '')
    const days = Number(qs.get('days') || 0)
    const since = days > 0 ? new Date(Date.now() - days * 86400000).toISOString() : ''
    const movements = [...store.movements]
      .filter(
        (m) =>
          (!type || m.type === type) &&
          (!itemId || m.itemId === itemId) &&
          (!since || m.createdAt >= since),
      )
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, 300)
      .map((m) => ({
        ...m,
        itemName: itemById(store, m.itemId)?.name || m.itemId,
        unit: itemById(store, m.itemId)?.unit || '',
      }))
    return clone({ movements })
  },

  async createMovement(body: any) {
    const store = loadStore()
    const { itemId, type, qty, reason } = body || {}
    const item = itemById(store, String(itemId || ''))
    if (!item) throw new Error('Item não encontrado.')
    const validTypes: MovementType[] = ['entrada', 'saida_entrega', 'saida_ecommerce', 'ajuste']
    if (!validTypes.includes(type)) throw new Error('Tipo de movimentação inválido.')
    const q = Number(qty)
    if (!Number.isFinite(q) || q === 0) {
      throw new Error('Informe uma quantidade válida (diferente de zero).')
    }
    if (type !== 'ajuste' && q < 0) {
      throw new Error('Quantidade deve ser positiva; só ajuste aceita sinal.')
    }
    if ((type === 'saida_entrega' || type === 'saida_ecommerce') && q > item.balance) {
      throw new Error(
        `Saída maior que o saldo: ${item.name} tem ${item.balance} ${item.unit} em estoque.`,
      )
    }
    if (type === 'ajuste' && item.balance + q < 0) {
      throw new Error(
        `Ajuste deixaria o saldo negativo: saldo atual é ${item.balance} ${item.unit}.`,
      )
    }
    const mov = applyMovement(store, item.id, type, q, String(reason || 'Movimentação manual'))
    saveStore(store)
    return clone({ movement: mov, item })
  },

  async orders(params = '') {
    const store = loadStore()
    const qs = parseParams(params)
    const status = String(qs.get('status') || '')
    const orders = [...store.orders]
      .filter((o) => !status || o.status === status)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map((o) => ({
        ...o,
        itemName: itemById(store, o.itemId)?.name || o.itemId,
        unit: itemById(store, o.itemId)?.unit || '',
        supplierName: store.suppliers.find((s) => s.id === o.supplierId)?.name || o.supplierId,
      }))
    return clone({ orders, suppliers: store.suppliers })
  },

  async createOrder(body: any) {
    const store = loadStore()
    const { supplierId, itemId, qty, unitPrice, expectedAt } = body || {}
    const item = itemById(store, String(itemId || ''))
    const supplier = store.suppliers.find((s) => s.id === supplierId)
    if (!item) throw new Error('Item não encontrado.')
    if (!supplier) throw new Error('Fornecedor não encontrado.')
    const q = Number(qty)
    const price = Number(unitPrice)
    if (!Number.isFinite(q) || q <= 0) {
      throw new Error('Quantidade do pedido deve ser maior que zero.')
    }
    if (!Number.isFinite(price) || price < 0) throw new Error('Preço unitário inválido.')
    const expectedParsed = parseExpectedAt(expectedAt, supplier.leadDays)
    if (!expectedParsed.ok) throw new Error(expectedParsed.error)
    const number = store.nextOrderNumber++
    const expected = expectedParsed.iso
    const order = {
      id: `pc-${number}`,
      number,
      supplierId: supplier.id,
      itemId: item.id,
      qty: q,
      unitPrice: price,
      total: Math.round(q * price * 100) / 100,
      status: 'pendente' as OrderStatus,
      createdAt: new Date().toISOString(),
      expectedAt: expected,
      receivedAt: null,
    }
    store.orders.push(order)
    saveStore(store)
    return clone({ order })
  },

  async setOrderStatus(id: string, statusRaw: string) {
    const store = loadStore()
    const order = store.orders.find((o) => o.id === id)
    if (!order) throw new Error('Pedido não encontrado.')
    const status = statusRaw as OrderStatus
    const valid: OrderStatus[] = [
      'pendente',
      'aprovado',
      'aguardando_entrega',
      'recebido',
      'cancelado',
    ]
    if (!valid.includes(status)) throw new Error('Status inválido.')
    if (order.status === 'recebido') {
      throw new Error('Pedido já recebido não muda de status (estoque já entrou).')
    }
    if (order.status === 'cancelado') throw new Error('Pedido cancelado não muda de status.')
    let item = itemById(store, order.itemId)
    if (!item) throw new Error('Item do pedido não encontrado.')
    if (status === 'recebido') {
      const conflict = checkOrderReceiveConflict(order, store.invoices)
      if (conflict) throw new Error(conflict)
      order.status = status
      order.receivedAt = new Date().toISOString()
      const newBalance = item.balance + order.qty
      if (newBalance > 0) {
        item.avgCost =
          Math.round(
            ((item.balance * item.avgCost + order.qty * order.unitPrice) / newBalance) * 10000,
          ) / 10000
      }
      applyMovement(
        store,
        item.id,
        'entrada',
        order.qty,
        'Recebimento — pedido de compra',
        `PC-${order.number}`,
      )
      item = itemById(store, order.itemId) || item
    } else {
      order.status = status
    }
    saveStore(store)
    return clone({ order, item })
  },

  async invoices(params = '') {
    const store = loadStore()
    const qs = parseParams(params)
    const now = new Date()
    const period = String(qs.get('period') || 'month')
    let from: Date
    let to: Date
    if (period === 'week') {
      from = new Date(now.getFullYear(), now.getMonth(), now.getDate())
      from.setDate(from.getDate() - ((from.getDay() + 6) % 7))
      to = new Date(from)
      to.setDate(to.getDate() + 7)
    } else if (period === 'custom') {
      from = new Date(String(qs.get('from') || ''))
      to = new Date(String(qs.get('to') || ''))
      if (isNaN(from.getTime()) || isNaN(to.getTime()) || to < from) {
        throw new Error('Período inválido: informe data inicial e final.')
      }
      to.setDate(to.getDate() + 1)
    } else {
      from = new Date(now.getFullYear(), now.getMonth(), 1)
      to = new Date(now.getFullYear(), now.getMonth() + 1, 1)
    }
    const summary = invoiceSummary(store, from.toISOString(), to.toISOString())
    const byProductMap = new Map<
      string,
      { itemId: string; qty: number; enteredQty: number; invoiceCount: number; value: number }
    >()
    for (const inv of summary.list) {
      for (const line of inv.items) {
        const row = byProductMap.get(line.itemId) || {
          itemId: line.itemId,
          qty: 0,
          enteredQty: 0,
          invoiceCount: 0,
          value: 0,
        }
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
        itemName: itemById(store, row.itemId)?.name || row.itemId,
        unit: itemById(store, row.itemId)?.unit || '',
      }))
    const weekly: { weekStart: string; arrived: number; entered: number; value: number }[] = []
    const thisMonday = new Date(now.getFullYear(), now.getMonth(), now.getDate())
    thisMonday.setDate(thisMonday.getDate() - ((thisMonday.getDay() + 6) % 7))
    for (let w = 7; w >= 0; w--) {
      const start = new Date(thisMonday)
      start.setDate(start.getDate() - w * 7)
      const end = new Date(start)
      end.setDate(end.getDate() + 7)
      const s = invoiceSummary(store, start.toISOString(), end.toISOString())
      weekly.push({
        weekStart: start.toISOString(),
        arrived: s.arrived,
        entered: s.entered,
        value: s.enteredValue,
      })
    }
    return clone({
      period,
      from: from.toISOString(),
      to: to.toISOString(),
      summary: {
        arrived: summary.arrived,
        entered: summary.entered,
        awaiting: summary.awaiting,
        enteredValue: summary.enteredValue,
        arrivedValue: summary.arrivedValue,
      },
      byProduct,
      weekly,
      invoices: [...summary.list]
        .sort((a, b) => b.arrivedAt.localeCompare(a.arrivedAt))
        .map((inv) => enrichInvoice(store, inv)),
    })
  },

  async createInvoice(body: any) {
    const store = loadStore()
    const { number, supplierId, arrivedAt, orderId, items } = body || {}
    const supplier = store.suppliers.find((s) => s.id === supplierId)
    if (!supplier) throw new Error('Fornecedor não encontrado.')
    const nfNumber = String(number || '').trim()
    if (!nfNumber) throw new Error('Informe o número da nota fiscal.')
    if (store.invoices.some((i) => i.supplierId === supplier.id && i.number === nfNumber)) {
      throw new Error(`NF ${nfNumber} desse fornecedor já foi registrada.`)
    }
    if (!Array.isArray(items) || items.length === 0) {
      throw new Error('Informe ao menos um item da nota fiscal.')
    }
    const lines: InvoiceItem[] = []
    for (const raw of items) {
      const item = itemById(store, String(raw?.itemId || ''))
      if (!item) throw new Error('Item da NF não encontrado.')
      const qty = Number(raw.qty)
      const unitPrice = Number(raw.unitPrice)
      if (!Number.isFinite(qty) || qty <= 0) {
        throw new Error(`Quantidade inválida para ${item.name}.`)
      }
      if (!Number.isFinite(unitPrice) || unitPrice < 0) {
        throw new Error(`Valor unitário inválido para ${item.name}.`)
      }
      lines.push({ itemId: item.id, qty, unitPrice, total: Math.round(qty * unitPrice * 100) / 100 })
    }
    let linkedOrder = null
    if (orderId) {
      linkedOrder = store.orders.find((o) => o.id === orderId) || null
      if (!linkedOrder) throw new Error('Pedido de compra vinculado não encontrado.')
    }
    const arrived = arrivedAt ? new Date(arrivedAt) : new Date()
    if (isNaN(arrived.getTime())) throw new Error('Data de chegada inválida.')
    const invoice: NotaFiscalEntrada = {
      id: `nf-${store.nextInvoiceSeq++}`,
      number: nfNumber,
      supplierId: supplier.id,
      arrivedAt: arrived.toISOString(),
      items: lines,
      total: Math.round(lines.reduce((s, i) => s + i.total, 0) * 100) / 100,
      status: 'aguardando_entrada',
      orderId: linkedOrder ? linkedOrder.id : null,
      enteredAt: null,
    }
    store.invoices.push(invoice)
    saveStore(store)
    return clone({ invoice: enrichInvoice(store, invoice) })
  },

  async enterInvoice(id: string) {
    const store = loadStore()
    const invoice = store.invoices.find((i) => i.id === id)
    if (!invoice) throw new Error('Nota fiscal não encontrada.')
    if (invoice.status === 'entrada_lancada') {
      throw new Error(
        `NF ${invoice.number} já teve a entrada lançada — não dá pra lançar duas vezes.`,
      )
    }
    const conflict = checkInvoiceEnterConflict(invoice, store.orders)
    if (conflict) throw new Error(conflict)
    for (const line of invoice.items) {
      if (!itemById(store, line.itemId)) {
        throw new Error(`Item da NF não encontrado: ${line.itemId}.`)
      }
    }
    const balances: { itemName: string; balance: number; unit: string }[] = []
    for (const line of invoice.items) {
      const item = itemById(store, line.itemId)!
      const newBalance = item.balance + line.qty
      if (newBalance > 0) {
        item.avgCost =
          Math.round(
            ((item.balance * item.avgCost + line.qty * line.unitPrice) / newBalance) * 10000,
          ) / 10000
      }
      applyMovement(
        store,
        item.id,
        'entrada',
        line.qty,
        'Entrada — nota fiscal de entrada',
        `NF ${invoice.number}`,
      )
      balances.push({ itemName: item.name, balance: item.balance, unit: item.unit })
    }
    invoice.status = 'entrada_lancada'
    invoice.enteredAt = new Date().toISOString()
    const order = invoice.orderId ? store.orders.find((o) => o.id === invoice.orderId) : null
    if (order && order.status !== 'recebido' && order.status !== 'cancelado') {
      order.status = 'recebido'
      order.receivedAt = invoice.enteredAt
    }
    saveStore(store)
    return clone({
      invoice: enrichInvoice(store, invoice),
      balances,
      orderNumber: order ? order.number : null,
    })
  },
}
