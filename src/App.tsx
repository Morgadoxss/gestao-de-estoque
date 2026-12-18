import { useCallback, useEffect, useState } from 'react'
import { api } from './api'
import {
  AreaLine, CARD_CLS, CATEGORY_COLORS, ChartCard, Donut, GroupedColumns,
  KpiCard, Legend, PBI, PBI_PALETTE, RankedBars, Slicer, StackedColumns, compactBRL, pctChange,
} from './charts'

const CATEGORIES: Record<string, string> = {
  'Materia-prima': 'Matéria-prima', Embalagem: 'Embalagem', Expedicao: 'Expedição',
  'E-commerce': 'E-commerce', Outros: 'Outros',
}
const MOV_LABEL: Record<string, string> = {
  entrada: 'Entrada (recebimento)', saida_entrega: 'Saída p/ entrega',
  saida_ecommerce: 'Saída e-commerce', ajuste: 'Ajuste',
}
const ORDER_LABEL: Record<string, string> = {
  pendente: 'Pendente', aprovado: 'Aprovado', aguardando_entrega: 'Aguardando entrega',
  recebido: 'Recebido', cancelado: 'Cancelado',
}
const ORDER_COLOR: Record<string, string> = {
  pendente: 'bg-amber-100 text-amber-800', aprovado: 'bg-sky-100 text-sky-800',
  aguardando_entrega: 'bg-violet-100 text-violet-800', recebido: 'bg-emerald-100 text-emerald-800',
  cancelado: 'bg-rose-100 text-rose-800',
}
const brl = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: v < 100 ? 2 : 0 })
const num = (v: number) => v.toLocaleString('pt-BR', { maximumFractionDigits: 2 })
const dateBR = (iso: string) => new Date(iso).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })
const dateTimeBR = (iso: string) => new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })

const INVOICE_LABEL: Record<string, string> = {
  aguardando_entrada: 'Aguardando entrada', entrada_lancada: 'Entrada lançada',
}
const INVOICE_COLOR: Record<string, string> = {
  aguardando_entrada: 'bg-amber-100 text-amber-800', entrada_lancada: 'bg-emerald-100 text-emerald-800',
}

type Tab = 'dashboard' | 'estoque' | 'movimentacoes' | 'compras' | 'notas'

export default function App() {
  const [tab, setTab] = useState<Tab>('dashboard')
  const [theme, setTheme] = useState(() => document.documentElement.classList.contains('dark') ? 'dark' : 'light')
  const [dash, setDash] = useState<any>(null)
  const [items, setItems] = useState<any[]>([])
  const [movements, setMovements] = useState<any[]>([])
  const [orders, setOrders] = useState<any[]>([])
  const [invoices, setInvoices] = useState<any>(null)
  const [meta, setMeta] = useState<any>({ items: [], suppliers: [] })
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('')
  const [onlyBelow, setOnlyBelow] = useState(false)
  const [movType, setMovType] = useState('')
  const [movDays, setMovDays] = useState('30')
  const [orderStatus, setOrderStatus] = useState('')
  const [repCategory, setRepCategory] = useState('')
  const [repType, setRepType] = useState('')
  const [repDays, setRepDays] = useState('14')
  const [invPeriod, setInvPeriod] = useState('month')
  const [invFrom, setInvFrom] = useState('')
  const [invTo, setInvTo] = useState('')
  const [openInvoice, setOpenInvoice] = useState('')

  const [movForm, setMovForm] = useState({ itemId: '', type: 'entrada', qty: '', reason: '' })
  const [orderForm, setOrderForm] = useState({ supplierId: '', itemId: '', qty: '', unitPrice: '' })
  const [invForm, setInvForm] = useState<{ number: string; supplierId: string; arrivedAt: string; orderId: string; items: { itemId: string; qty: string; unitPrice: string }[] }>(
    { number: '', supplierId: '', arrivedAt: '', orderId: '', items: [{ itemId: '', qty: '', unitPrice: '' }] },
  )

  const load = useCallback(async () => {
    try {
      const invParams = invPeriod === 'custom' && invFrom && invTo
        ? `?period=custom&from=${invFrom}&to=${invTo}` : `?period=${invPeriod === 'custom' ? 'month' : invPeriod}`
      const [d, it, mv, od, mt, inv] = await Promise.all([
        api.dashboard(),
        api.items(`?search=${encodeURIComponent(search)}&category=${category}${onlyBelow ? '&belowMin=1' : ''}`),
        api.movements(`?type=${movType}&days=${movDays}`),
        api.orders(orderStatus ? `?status=${orderStatus}` : ''),
        api.meta(),
        api.invoices(invParams),
      ])
      setDash(d); setItems(it.items); setMovements(mv.movements); setOrders(od.orders); setMeta(mt); setInvoices(inv)
      setError('')
    } catch (e: any) { setError(e.message) }
  }, [search, category, onlyBelow, movType, movDays, orderStatus, invPeriod, invFrom, invTo])

  useEffect(() => { load() }, [load])

  const toggleTheme = () => {
    const next = theme === 'dark' ? 'light' : 'dark'
    setTheme(next)
    document.documentElement.classList.toggle('dark', next === 'dark')
    try { localStorage.setItem('gestao-de-estoque-theme', next) } catch {}
  }

  const flash = (msg: string) => { setNotice(msg); setTimeout(() => setNotice(''), 4000) }

  const submitMovement = async () => {
    try {
      const r = await api.createMovement({ ...movForm, qty: Number(movForm.qty) })
      flash(`Movimentação registrada. Saldo de ${r.item.name}: ${num(r.item.balance)} ${r.item.unit}.`)
      setMovForm({ ...movForm, qty: '', reason: '' })
      load()
    } catch (e: any) { setError(e.message) }
  }

  const submitOrder = async () => {
    try {
      const r = await api.createOrder({ ...orderForm, qty: Number(orderForm.qty), unitPrice: Number(orderForm.unitPrice) })
      flash(`Pedido PC-${r.order.number} criado (${brl(r.order.total)}), aguardando aprovação.`)
      setOrderForm({ supplierId: '', itemId: '', qty: '', unitPrice: '' })
      load()
    } catch (e: any) { setError(e.message) }
  }

  const changeOrderStatus = async (id: string, status: string) => {
    try {
      const r = await api.setOrderStatus(id, status)
      flash(status === 'recebido'
        ? `Pedido PC-${r.order.number} recebido: entrada no estoque feita. Saldo: ${num(r.item.balance)} ${r.item.unit}.`
        : `Pedido PC-${r.order.number} agora está: ${ORDER_LABEL[status]}.`)
      load()
    } catch (e: any) { setError(e.message) }
  }

  const submitInvoice = async () => {
    try {
      const r = await api.createInvoice({
        number: invForm.number, supplierId: invForm.supplierId,
        arrivedAt: invForm.arrivedAt || undefined,
        orderId: invForm.orderId || undefined,
        items: invForm.items.map((l) => ({ itemId: l.itemId, qty: Number(l.qty), unitPrice: Number(l.unitPrice) })),
      })
      flash(`NF ${r.invoice.number} registrada (${brl(r.invoice.total)}), aguardando entrada.`)
      setInvForm({ number: '', supplierId: '', arrivedAt: '', orderId: '', items: [{ itemId: '', qty: '', unitPrice: '' }] })
      load()
    } catch (e: any) { setError(e.message) }
  }

  const enterInvoice = async (inv: any) => {
    try {
      const r = await api.enterInvoice(inv.id)
      flash(`Entrada da NF ${inv.number} lançada: ${r.balances.map((b: any) => `${b.itemName} → ${num(b.balance)} ${b.unit}`).join(' · ')}`)
      load()
    } catch (e: any) { setError(e.message) }
  }

  const suggestPurchase = (item: any) => {
    setTab('compras')
    setOrderForm({ supplierId: '', itemId: item.id, qty: String(Math.ceil(item.minStock * 1.5 - item.balance)), unitPrice: String(item.avgCost) })
    flash(`${item.name} está abaixo do mínimo — pedido sugerido já preenchido, é só escolher o fornecedor.`)
  }

  const inputCls = 'w-full rounded-[2px] border border-[var(--ec-border)] bg-[var(--ec-surface)] px-2.5 py-2 text-[13px] text-[var(--ec-text)]'
  const cardCls = CARD_CLS

  // ----- relatório: segmentadores filtram todos os visuais (cross-filtering) -----
  const repDaysN = Number(repDays)
  const dayKey = (offset: number) => {
    const d = new Date(); d.setDate(d.getDate() - offset)
    return d.toISOString().slice(0, 10)
  }
  const startKey = dayKey(repDaysN - 1)
  const prevStartKey = dayKey(repDaysN * 2 - 1)
  const movAll: any[] = dash?.movDaily || []
  const movMatch = (m: any) =>
    (!repCategory || m.category === repCategory) && (!repType || m.type === repType)
  const movCur = movAll.filter((m) => movMatch(m) && m.date >= startKey)
  const movPrev = movAll.filter((m) => movMatch(m) && m.date >= prevStartKey && m.date < startKey)
  const hasPrev = repDaysN * 2 <= 30
  const sumMov = (list: any[], types: string[]) =>
    list.filter((m) => types.includes(m.type)).reduce((sum, m) => sum + m.value, 0)
  const entriesValue = sumMov(movCur, ['entrada'])
  const exitsValue = sumMov(movCur, ['saida_entrega', 'saida_ecommerce'])
  const entriesPrev = sumMov(movPrev, ['entrada'])
  const exitsPrev = sumMov(movPrev, ['saida_entrega', 'saida_ecommerce'])
  const chartData = Array.from({ length: repDaysN }, (_, i) => {
    const key = dayKey(repDaysN - 1 - i)
    const dayMovs = movCur.filter((m) => m.date === key)
    return {
      label: dateBR(key + 'T12:00:00'),
      a: sumMov(dayMovs, ['entrada']),
      b: sumMov(dayMovs, ['saida_entrega', 'saida_ecommerce']),
    }
  })
  const ordAll: any[] = dash?.ordersDaily || []
  const ordMatch = (o: any) => !repCategory || o.category === repCategory
  const ordCur = ordAll.filter((o) => ordMatch(o) && o.date >= startKey)
  const ordPrev = ordAll.filter((o) => ordMatch(o) && o.date >= prevStartKey && o.date < startKey)
  const purchasesValue = ordCur.reduce((sum, o) => sum + o.total, 0)
  const purchasesCount = ordCur.reduce((sum, o) => sum + o.count, 0)
  const purchasesPrev = ordPrev.reduce((sum, o) => sum + o.total, 0)
  const supplierAgg = new Map<string, { total: number; count: number }>()
  for (const o of ordCur) {
    const row = supplierAgg.get(o.supplierName) || { total: 0, count: 0 }
    row.total += o.total; row.count += o.count
    supplierAgg.set(o.supplierName, row)
  }
  const supplierRows = [...supplierAgg.entries()]
    .map(([supplierName, r]) => ({ supplierName, ...r }))
    .sort((a, b) => b.total - a.total)
  const repItems = (meta.items || []).filter((i: any) => !repCategory || i.category === repCategory)
  const repStockValue = repItems.reduce((sum: number, i: any) => sum + i.balance * i.avgCost, 0)
  const repBelowMin = repItems.filter((i: any) => i.balance < i.minStock)
  const topAgg = new Map<string, { qty: number; value: number }>()
  for (const m of movCur) {
    const row = topAgg.get(m.itemId) || { qty: 0, value: 0 }
    row.qty += m.qty; row.value += m.value
    topAgg.set(m.itemId, row)
  }
  const topRows = [...topAgg.entries()]
    .map(([itemId, r]) => ({ item: (meta.items || []).find((i: any) => i.id === itemId), ...r }))
    .filter((r) => r.item)
    .sort((a, b) => b.qty - a.qty)
    .slice(0, 6)
  const matrixRows = [...repItems]
    .map((i: any) => ({ ...i, stockValue: i.balance * i.avgCost, belowMin: i.balance < i.minStock }))
    .sort((a: any, b: any) => b.stockValue - a.stockValue)
  const matrixMax = Math.max(1, ...matrixRows.map((i: any) => i.stockValue))
  const periodLabel = `últimos ${repDaysN} dias`
  const deltaLabel = `vs ${repDaysN} dias anteriores`

  return (
    <div className="min-h-screen bg-[var(--ec-bg)] text-[var(--ec-text)]">
      <header className="sticky top-0 z-20 border-b border-[var(--ec-border)] bg-[var(--ec-surface)]">
        <div className="mx-auto flex max-w-[1280px] items-center justify-between gap-3 px-3 pt-2.5 sm:px-4">
          <div className="flex items-baseline gap-2">
            <h1 className="text-base font-semibold leading-tight">Gestão de Estoque</h1>
            <p className="hidden text-xs text-[var(--ec-muted)] sm:block">Compras, recebimento e expedição — indústria de vidro</p>
          </div>
          <button onClick={toggleTheme}
            className="rounded-[2px] border border-[var(--ec-border)] px-2.5 py-1 text-xs hover:bg-[var(--ec-surface2)]">
            {theme === 'dark' ? 'Tema claro' : 'Tema escuro'}
          </button>
        </div>
        <nav className="mx-auto flex max-w-[1280px] gap-4 overflow-x-auto px-3 sm:px-4" aria-label="Páginas do relatório">
          {([['dashboard', 'Dashboard'], ['estoque', 'Estoque'], ['movimentacoes', 'Movimentações'], ['compras', 'Compras'], ['notas', 'Notas fiscais']] as [Tab, string][]).map(([t, label]) => (
            <button key={t} onClick={() => setTab(t)}
              className={`shrink-0 border-b-2 px-0.5 pb-2 pt-2 text-[13px] ${
                tab === t
                  ? 'border-[#118DFF] font-semibold text-[var(--ec-text)]'
                  : 'border-transparent text-[var(--ec-muted)] hover:text-[var(--ec-text)]'
              }`}>
              {label}
            </button>
          ))}
        </nav>
      </header>

      <main className="mx-auto max-w-[1280px] space-y-2.5 px-3 py-3 sm:px-4">
        {error && <div className="rounded-[2px] border border-[#E8B4B8] bg-[#FDF3F4] px-3 py-2 text-[13px] text-[#8E0C18] dark:bg-[#3B1D20] dark:text-[#F3B8BE]">{error}<button className="ml-3 underline" onClick={() => setError('')}>fechar</button></div>}
        {notice && <div className="rounded-[2px] border border-[#A7D7AE] bg-[#F1FAF2] px-3 py-2 text-[13px] text-[#0B5A12] dark:bg-[#17301B] dark:text-[#A7D7AE]">{notice}</div>}
        {!dash && !error && <p className="py-10 text-center text-[var(--ec-muted)]">Carregando…</p>}

        {dash && tab === 'dashboard' && (
          <>
            {/* título do relatório + segmentadores */}
            <section className={cardCls}>
              <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5">
                <h2 className="text-lg font-semibold leading-tight">Estoque, compras e movimentações</h2>
                <p className="text-xs text-[var(--ec-muted)]">
                  Atualizado em {new Date().toLocaleDateString('pt-BR')} · dados fictícios de simulação
                </p>
              </div>
              <div className="mt-2.5 grid gap-x-6 gap-y-2 border-t border-[var(--ec-grid)] pt-2.5 md:grid-cols-[1fr_auto_auto]">
                <Slicer title="Categoria" value={repCategory} onChange={setRepCategory}
                  options={[{ value: '', label: 'Todas' },
                    ...Object.entries(CATEGORIES).map(([v, l]) => ({ value: v, label: l }))]} />
                <Slicer title="Tipo de movimentação" value={repType} onChange={setRepType}
                  options={[
                    { value: '', label: 'Todas' },
                    { value: 'entrada', label: 'Entradas' },
                    { value: 'saida_entrega', label: 'Saídas p/ entrega' },
                    { value: 'saida_ecommerce', label: 'Saídas e-commerce' },
                  ]} />
                <Slicer title="Período" value={repDays} onChange={setRepDays}
                  options={[
                    { value: '7', label: '7 dias' },
                    { value: '14', label: '14 dias' },
                    { value: '30', label: '30 dias' },
                  ]} />
              </div>
            </section>

            <section className="grid grid-cols-2 gap-2.5 lg:grid-cols-5">
              <KpiCard label="Valor em estoque" value={brl(repStockValue)}
                sub={`${repItems.length} itens${repCategory ? ` · ${CATEGORIES[repCategory]}` : ' cadastrados'}`} />
              <KpiCard label={`Compras (${periodLabel})`} value={brl(purchasesValue)}
                sub={`${purchasesCount} pedidos`}
                delta={hasPrev ? pctChange(purchasesValue, purchasesPrev) : null} deltaLabel={deltaLabel} />
              <KpiCard label={`Entradas (${periodLabel})`} value={brl(entriesValue)}
                sub="recebimento de mercadoria"
                delta={hasPrev ? pctChange(entriesValue, entriesPrev) : null} deltaLabel={deltaLabel} />
              <KpiCard label={`Saídas (${periodLabel})`} value={brl(exitsValue)}
                sub="expedição + e-commerce"
                delta={hasPrev ? pctChange(exitsValue, exitsPrev) : null} deltaLabel={deltaLabel} />
              <KpiCard label="Itens abaixo do mínimo" value={String(repBelowMin.length)}
                sub={repBelowMin.length ? 'precisa comprar' : 'nenhum item crítico'} />
            </section>

            <div className="grid gap-2.5 xl:grid-cols-3">
              <ChartCard className="xl:col-span-2"
                title="Entradas e saídas por dia"
                subtitle={`Valor movimentado (R$) · ${periodLabel}`}
                legend={<Legend items={[
                  { label: 'Entradas', color: PBI.blue },
                  { label: 'Saídas', color: PBI.orange },
                ]} />}>
                <GroupedColumns data={chartData}
                  aName="Entradas" bName="Saídas"
                  aColor={PBI.blue} bColor={PBI.orange}
                  format={brl} formatAxis={compactBRL} />
              </ChartCard>
              <ChartCard title="Valor em estoque por categoria"
                subtitle="Clique numa categoria para filtrar o relatório">
                <Donut centerLabel="em estoque" format={brl}
                  onSelect={(label) => {
                    const entry = Object.entries(CATEGORIES).find(([, l]) => l === label)
                    setRepCategory(entry && repCategory !== entry[0] ? entry[0] : '')
                  }}
                  data={(dash.stockByCategory || []).map((r: any, i: number) => ({
                    label: CATEGORIES[r.category] || r.category,
                    value: r.value,
                    color: CATEGORY_COLORS[r.category] || PBI_PALETTE[i % PBI_PALETTE.length],
                    sub: `${r.items} ${r.items === 1 ? 'item' : 'itens'}`,
                  }))} />
              </ChartCard>
            </div>

            <div className="grid gap-2.5 lg:grid-cols-2">
              <ChartCard title="Itens mais movimentados"
                subtitle={`Quantidade movimentada · ${periodLabel}`}>
                <RankedBars data={topRows.map((t: any) => ({
                  label: t.item.name,
                  sub: CATEGORIES[t.item.category],
                  value: t.qty,
                  display: `${num(t.qty)} ${t.item.unit}`,
                  title: `${t.item.name}: ${num(t.qty)} ${t.item.unit} (${brl(t.value)})`,
                }))} />
              </ChartCard>
              <ChartCard title="Compras por fornecedor"
                subtitle={`Valor dos pedidos · ${periodLabel}`}>
                <RankedBars data={supplierRows.map((r: any) => ({
                  label: r.supplierName.replace(' (fictícia)', ''),
                  sub: `${r.count} ${r.count === 1 ? 'pedido' : 'pedidos'}${purchasesValue ? ` · ${Math.round((r.total / purchasesValue) * 100)}%` : ''}`,
                  value: r.total,
                  display: brl(r.total),
                  title: `${r.supplierName}: ${brl(r.total)} em ${r.count} pedidos`,
                }))} />
              </ChartCard>
            </div>

            <div className="grid gap-2.5 lg:grid-cols-2">
              <section className={cardCls}>
                <h2 className="text-[13px] font-semibold">Itens abaixo do estoque mínimo</h2>
                {repBelowMin.length === 0 && (
                  <p className="mt-1 text-xs text-[var(--ec-muted)]">Nenhum item abaixo do mínimo no filtro atual.</p>
                )}
                <table className="mt-1 w-full text-left text-xs">
                  <tbody className="divide-y divide-[var(--ec-grid)]">
                    {repBelowMin.map((i: any) => (
                      <tr key={i.id}>
                        <td className="py-1.5 pr-2">
                          <span className="font-semibold">{i.name}</span>
                          <span className="block text-[var(--ec-muted)]">
                            saldo {num(i.balance)} {i.unit} · mínimo {num(i.minStock)} {i.unit} · faltam {num(i.minStock - i.balance)} {i.unit}
                          </span>
                        </td>
                        <td className="py-1.5 text-right">
                          <button onClick={() => suggestPurchase(i)}
                            className="rounded-[2px] border border-[var(--ec-border)] px-2 py-1 font-semibold hover:bg-[var(--ec-surface2)]">
                            Sugerir compra
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </section>
              <section className={cardCls}>
                <h2 className="text-[13px] font-semibold">Pedidos aguardando recebimento</h2>
                {dash.awaitingOrders.length === 0 && (
                  <p className="mt-1 text-xs text-[var(--ec-muted)]">Nenhum pedido a caminho.</p>
                )}
                <table className="mt-1 w-full text-left text-xs">
                  <tbody className="divide-y divide-[var(--ec-grid)]">
                    {dash.awaitingOrders.map((o: any) => (
                      <tr key={o.id}>
                        <td className="py-1.5 pr-2">
                          <span className="font-semibold">PC-{o.number}</span> · {meta.items.find((i: any) => i.id === o.itemId)?.name}
                        </td>
                        <td className="whitespace-nowrap py-1.5 pr-2 text-[var(--ec-muted)]">previsão {dateBR(o.expectedAt)}</td>
                        <td className="whitespace-nowrap py-1.5 text-right font-semibold [font-variant-numeric:tabular-nums]">{brl(o.total)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {dash.invoicesMonth && (
                  <p className="mt-2 border-t border-[var(--ec-grid)] pt-2 text-xs text-[var(--ec-muted)]">
                    Notas fiscais de entrada no mês: chegaram{' '}
                    <strong className="text-[var(--ec-text)]">{dash.invoicesMonth.arrived}</strong> · entrada lançada{' '}
                    <strong className="text-[var(--ec-text)]">{dash.invoicesMonth.entered}</strong> ({brl(dash.invoicesMonth.enteredValue)}) · aguardando{' '}
                    <strong className={dash.invoicesMonth.awaiting ? 'text-[#B26A00]' : 'text-[var(--ec-text)]'}>{dash.invoicesMonth.awaiting}</strong>{' '}
                    <button onClick={() => setTab('notas')} className="font-semibold text-[var(--ec-accent-dark)] underline">
                      Ver levantamento
                    </button>
                  </p>
                )}
              </section>
            </div>

            <section className={cardCls}>
              <h2 className="text-[13px] font-semibold">Itens em estoque</h2>
              <p className="text-[11px] text-[var(--ec-muted)]">
                Saldo, estoque mínimo e valor em estoque{repCategory ? ` · ${CATEGORIES[repCategory]}` : ''}
              </p>
              <div className="mt-1 overflow-x-auto">
                <table className="w-full min-w-[640px] text-left text-xs">
                  <thead>
                    <tr className="border-b border-[var(--ec-border)] text-[var(--ec-muted)]">
                      <th className="py-1.5 pr-3 font-semibold">Item</th>
                      <th className="py-1.5 pr-3 font-semibold">Categoria</th>
                      <th className="py-1.5 pr-3 text-right font-semibold">Saldo</th>
                      <th className="py-1.5 pr-3 text-right font-semibold">Mínimo</th>
                      <th className="py-1.5 pr-3 text-right font-semibold">Custo médio</th>
                      <th className="py-1.5 pr-3 font-semibold">Valor em estoque</th>
                      <th className="py-1.5 font-semibold">Situação</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--ec-grid)]">
                    {matrixRows.map((i: any) => (
                      <tr key={i.id} className="hover:bg-[var(--ec-surface2)]">
                        <td className="py-1.5 pr-3">
                          <span className="font-semibold">{i.name}</span>
                          <span className="block text-[11px] text-[var(--ec-muted)]">{i.code}</span>
                        </td>
                        <td className="py-1.5 pr-3">{CATEGORIES[i.category]}</td>
                        <td className={`py-1.5 pr-3 text-right [font-variant-numeric:tabular-nums] ${i.belowMin ? 'font-semibold text-[#C50F1F]' : ''}`}>
                          {num(i.balance)} {i.unit}
                        </td>
                        <td className="py-1.5 pr-3 text-right [font-variant-numeric:tabular-nums]">{num(i.minStock)} {i.unit}</td>
                        <td className="py-1.5 pr-3 text-right [font-variant-numeric:tabular-nums]">{brl(i.avgCost)}</td>
                        <td className="relative min-w-36 py-1.5 pr-3">
                          <span className="absolute inset-y-[3px] left-0 bg-[#CFE4F7] dark:bg-[#1B3A57]"
                            style={{ width: `${Math.max(2, (i.stockValue / matrixMax) * 100)}%` }} />
                          <span className="relative font-semibold [font-variant-numeric:tabular-nums]">{brl(i.stockValue)}</span>
                        </td>
                        <td className={`py-1.5 font-semibold ${i.belowMin ? 'text-[#C50F1F]' : 'text-[#107C10]'}`}>
                          {i.belowMin ? 'Abaixo do mínimo' : 'OK'}
                        </td>
                      </tr>
                    ))}
                    {matrixRows.length === 0 && (
                      <tr><td colSpan={7} className="py-3 text-[var(--ec-muted)]">Nenhum item no filtro atual.</td></tr>
                    )}
                  </tbody>
                  <tfoot>
                    <tr className="border-t border-[var(--ec-border)] font-semibold">
                      <td className="py-1.5 pr-3" colSpan={5}>Total</td>
                      <td className="py-1.5 pr-3 [font-variant-numeric:tabular-nums]">{brl(repStockValue)}</td>
                      <td />
                    </tr>
                  </tfoot>
                </table>
              </div>
            </section>
          </>
        )}

        {tab === 'estoque' && (
          <>
            <section className={`${cardCls} flex flex-wrap gap-2`}>
              <input className={`${inputCls} min-w-44 flex-1`} placeholder="Buscar item ou código…" value={search} onChange={(e) => setSearch(e.target.value)} />
              <select className={`${inputCls} w-auto`} value={category} onChange={(e) => setCategory(e.target.value)}>
                <option value="">Todas as categorias</option>
                {Object.entries(CATEGORIES).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>
              <label className="flex items-center gap-2 text-sm font-semibold">
                <input type="checkbox" checked={onlyBelow} onChange={(e) => setOnlyBelow(e.target.checked)} /> Só abaixo do mínimo
              </label>
            </section>
            <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {items.map((i) => (
                <article key={i.id} className={`${cardCls} ${i.belowMin ? 'border-amber-400' : ''}`}>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-xs font-bold text-[var(--ec-muted)]">{i.code} · {CATEGORIES[i.category]}</p>
                      <h3 className="text-[13px] font-semibold leading-snug">{i.name}</h3>
                    </div>
                    {i.belowMin && <span className="shrink-0 rounded-[2px] bg-amber-100 px-2 py-1 text-xs font-semibold text-amber-800">ABAIXO DO MÍN.</span>}
                  </div>
                  <p className="mt-2 text-2xl font-semibold">{num(i.balance)} <span className="text-sm font-bold text-[var(--ec-muted)]">{i.unit}</span></p>
                  <p className="text-xs text-[var(--ec-muted)]">mínimo {num(i.minStock)} {i.unit} · custo médio {brl(i.avgCost)}/{i.unit} · em estoque {brl(i.stockValue)}</p>
                  <div className="mt-2 h-2 bg-[var(--ec-surface2)]">
                    <div className={`h-full ${i.belowMin ? 'bg-amber-500' : 'bg-[#0F6CBD]'}`} style={{ width: `${Math.min(100, (i.balance / (i.minStock * 2)) * 100)}%` }} />
                  </div>
                  {i.belowMin && <button onClick={() => suggestPurchase(i)} className="mt-3 w-full rounded-[2px] bg-[#0F6CBD] py-2 font-bold text-white">Sugerir compra</button>}
                </article>
              ))}
              {items.length === 0 && <p className="text-[var(--ec-muted)]">Nenhum item com esse filtro.</p>}
            </section>
          </>
        )}

        {tab === 'movimentacoes' && (
          <>
            <section className={cardCls}>
              <h2 className="text-[13px] font-semibold">Registrar movimentação</h2>
              <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
                <select className={inputCls} value={movForm.itemId} onChange={(e) => setMovForm({ ...movForm, itemId: e.target.value })}>
                  <option value="">Escolha o item…</option>
                  {meta.items.map((i: any) => <option key={i.id} value={i.id}>{i.name} ({num(i.balance)} {i.unit})</option>)}
                </select>
                <select className={inputCls} value={movForm.type} onChange={(e) => setMovForm({ ...movForm, type: e.target.value })}>
                  {Object.entries(MOV_LABEL).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                </select>
                <input className={inputCls} type="number" placeholder={movForm.type === 'ajuste' ? 'Qtd (com sinal)' : 'Quantidade'} value={movForm.qty} onChange={(e) => setMovForm({ ...movForm, qty: e.target.value })} />
                <input className={inputCls} placeholder="Motivo (ex.: carregamento p/ entrega)" value={movForm.reason} onChange={(e) => setMovForm({ ...movForm, reason: e.target.value })} />
                <button onClick={submitMovement} className="rounded-[2px] bg-[#0F6CBD] py-2 text-[13px] font-semibold text-white">Registrar</button>
              </div>
              <p className="mt-2 text-xs text-[var(--ec-muted)]">Saída maior que o saldo é bloqueada. Ajuste aceita quantidade negativa (inventário/avaria).</p>
            </section>
            <section className={`${cardCls} flex flex-wrap gap-2`}>
              <select className={`${inputCls} w-auto`} value={movType} onChange={(e) => setMovType(e.target.value)}>
                <option value="">Todos os tipos</option>
                {Object.entries(MOV_LABEL).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>
              <select className={`${inputCls} w-auto`} value={movDays} onChange={(e) => setMovDays(e.target.value)}>
                <option value="7">Últimos 7 dias</option><option value="14">Últimos 14 dias</option>
                <option value="30">Últimos 30 dias</option><option value="0">Tudo</option>
              </select>
            </section>
            <section className={cardCls}>
              <ul className="divide-y divide-[var(--ec-border)] text-sm">
                {movements.map((m) => (
                  <li key={m.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                    <span>
                      <strong className={m.type === 'entrada' ? 'text-emerald-600' : m.type === 'ajuste' ? 'text-amber-600' : 'text-[#0F6CBD]'}>
                        {m.type === 'entrada' ? '+' : m.type === 'ajuste' ? '' : '−'}{num(m.qty)} {m.unit}
                      </strong>{' '}· {m.itemName}
                      <br /><span className="text-xs text-[var(--ec-muted)]">{MOV_LABEL[m.type]} · {m.reason}{m.ref ? ` · ${m.ref}` : ''}</span>
                    </span>
                    <span className="text-xs text-[var(--ec-muted)]">{dateTimeBR(m.createdAt)}</span>
                  </li>
                ))}
                {movements.length === 0 && <li className="py-3 text-[var(--ec-muted)]">Nenhuma movimentação nesse filtro.</li>}
              </ul>
            </section>
          </>
        )}

        {tab === 'compras' && (
          <>
            <section className={cardCls}>
              <h2 className="text-[13px] font-semibold">Novo pedido de compra</h2>
              <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
                <select className={inputCls} value={orderForm.itemId} onChange={(e) => {
                  const item = meta.items.find((i: any) => i.id === e.target.value)
                  setOrderForm({ ...orderForm, itemId: e.target.value, unitPrice: item ? String(item.avgCost) : orderForm.unitPrice })
                }}>
                  <option value="">Escolha o item…</option>
                  {meta.items.map((i: any) => <option key={i.id} value={i.id}>{i.name}{i.balance < i.minStock ? '' : ''}</option>)}
                </select>
                <select className={inputCls} value={orderForm.supplierId} onChange={(e) => setOrderForm({ ...orderForm, supplierId: e.target.value })}>
                  <option value="">Fornecedor…</option>
                  {meta.suppliers.map((s: any) => <option key={s.id} value={s.id}>{s.name} · {s.city} · {s.leadDays}d</option>)}
                </select>
                <input className={inputCls} type="number" placeholder="Quantidade" value={orderForm.qty} onChange={(e) => setOrderForm({ ...orderForm, qty: e.target.value })} />
                <input className={inputCls} type="number" step="0.01" placeholder="Preço unit. (R$)" value={orderForm.unitPrice} onChange={(e) => setOrderForm({ ...orderForm, unitPrice: e.target.value })} />
                <button onClick={submitOrder} className="rounded-[2px] bg-[#0F6CBD] py-2 text-[13px] font-semibold text-white">
                  Criar pedido{orderForm.qty && orderForm.unitPrice ? ` · ${brl(Number(orderForm.qty) * Number(orderForm.unitPrice))}` : ''}
                </button>
              </div>
            </section>
            <section className={`${cardCls} flex flex-wrap gap-2`}>
              <select className={`${inputCls} w-auto`} value={orderStatus} onChange={(e) => setOrderStatus(e.target.value)}>
                <option value="">Todos os status</option>
                {Object.entries(ORDER_LABEL).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>
            </section>
            <section className="grid gap-3 sm:grid-cols-2">
              {orders.map((o) => (
                <article key={o.id} className={cardCls}>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-xs font-bold text-[var(--ec-muted)]">PC-{o.number} · criado {dateBR(o.createdAt)}</p>
                      <h3 className="text-[13px] font-semibold leading-snug">{o.itemName}</h3>
                      <p className="text-xs text-[var(--ec-muted)]">{o.supplierName}</p>
                    </div>
                    <span className={`shrink-0 rounded-[2px] px-2 py-1 text-xs font-semibold ${ORDER_COLOR[o.status]}`}>{ORDER_LABEL[o.status]}</span>
                  </div>
                  <p className="mt-2 text-sm">{num(o.qty)} {o.unit} × {brl(o.unitPrice)} = <strong>{brl(o.total)}</strong></p>
                  <p className="text-xs text-[var(--ec-muted)]">previsão {dateBR(o.expectedAt)}{o.receivedAt ? ` · recebido ${dateBR(o.receivedAt)}` : ''}</p>
                  {o.status !== 'recebido' && o.status !== 'cancelado' && (
                    <div className="mt-3 flex flex-wrap gap-2">
                      {o.status === 'pendente' && <button onClick={() => changeOrderStatus(o.id, 'aprovado')} className="rounded-[2px] bg-sky-600 px-3 py-2 text-sm font-bold text-white">Aprovar</button>}
                      {o.status === 'aprovado' && <button onClick={() => changeOrderStatus(o.id, 'aguardando_entrega')} className="rounded-[2px] bg-violet-600 px-3 py-2 text-sm font-bold text-white">Marcar a caminho</button>}
                      <button onClick={() => changeOrderStatus(o.id, 'recebido')} className="rounded-[2px] bg-emerald-600 px-3 py-2 text-sm font-bold text-white">Receber (entra no estoque)</button>
                      <button onClick={() => changeOrderStatus(o.id, 'cancelado')} className="rounded-[2px] bg-[var(--ec-surface2)] px-3 py-2 text-sm font-bold">Cancelar</button>
                    </div>
                  )}
                </article>
              ))}
              {orders.length === 0 && <p className="text-[var(--ec-muted)]">Nenhum pedido nesse status.</p>}
            </section>
          </>
        )}

        {tab === 'notas' && invoices && (
          <>
            <section className={cardCls}>
              <h2 className="text-[13px] font-semibold">Levantamento de notas fiscais de entrada</h2>
              <p className="text-xs text-[var(--ec-muted)]">Só entrada: quantas NFs chegaram, de quais produtos, quanto chegou e quantas já deram entrada no estoque.</p>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                {([['week', 'Semana atual'], ['month', 'Mês atual'], ['custom', 'Período']] as [string, string][]).map(([p, label]) => (
                  <button key={p} onClick={() => setInvPeriod(p)}
                    className={`rounded-[2px] px-4 py-2 text-sm font-bold ${invPeriod === p ? 'bg-[#0F6CBD] text-white' : 'bg-[var(--ec-surface2)] text-[var(--ec-muted)]'}`}>
                    {label}
                  </button>
                ))}
                {invPeriod === 'custom' && (
                  <>
                    <input type="date" className={`${inputCls} w-auto`} value={invFrom} onChange={(e) => setInvFrom(e.target.value)} />
                    <span className="text-sm text-[var(--ec-muted)]">até</span>
                    <input type="date" className={`${inputCls} w-auto`} value={invTo} onChange={(e) => setInvTo(e.target.value)} />
                  </>
                )}
              </div>
            </section>

            <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <KpiCard label="NFs que chegaram" value={String(invoices.summary.arrived)}
                sub={brl(invoices.summary.arrivedValue) + ' em mercadoria'} color={PBI.blue}
                spark={invoices.weekly.map((w: any) => w.arrived)} />
              <KpiCard label="Deram entrada" value={String(invoices.summary.entered)}
                sub="lançadas no estoque" color={PBI.teal}
                spark={invoices.weekly.map((w: any) => w.entered)} />
              <KpiCard label="Aguardando entrada" value={String(invoices.summary.awaiting)}
                sub={invoices.summary.awaiting ? 'precisa lançar' : 'tudo lançado'}
                color={invoices.summary.awaiting ? PBI.orange : PBI.green} />
              <KpiCard label="Valor total entrado" value={brl(invoices.summary.enteredValue)}
                sub="no período" color={PBI.purple}
                spark={invoices.weekly.map((w: any) => w.value)} />
            </section>

            <div className="grid gap-4 lg:grid-cols-2">
              <section className={cardCls}>
                <h2 className="text-[13px] font-semibold">Quanto chegou de cada produto</h2>
                <div className="mt-2 overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead><tr className="text-xs uppercase text-[var(--ec-muted)]">
                      <th className="py-1 pr-2">Produto</th><th className="py-1 pr-2">Chegou</th>
                      <th className="py-1 pr-2">NFs</th><th className="py-1">Valor</th>
                    </tr></thead>
                    <tbody className="divide-y divide-[var(--ec-border)]">
                      {invoices.byProduct.map((r: any, i: number) => (
                        <tr key={r.itemId}>
                          <td className="py-2 pr-2">{r.itemName}
                            <span className="mt-1 block h-1.5 w-full max-w-40 overflow-hidden rounded-[2px] bg-[var(--ec-surface2)]">
                              <span className="block h-full rounded-[2px]"
                                style={{
                                  width: `${Math.max(3, (r.value / Math.max(1, ...invoices.byProduct.map((x: any) => x.value))) * 100)}%`,
                                  background: PBI_PALETTE[i % PBI_PALETTE.length],
                                }} />
                            </span>
                          </td>
                          <td className="py-2 pr-2"><strong>{num(r.qty)} {r.unit}</strong>
                            {r.enteredQty < r.qty && <span className="block text-xs text-amber-600">{num(r.qty - r.enteredQty)} {r.unit} aguardando</span>}
                          </td>
                          <td className="py-2 pr-2">{r.invoiceCount}</td>
                          <td className="py-2">{brl(r.value)}</td>
                        </tr>
                      ))}
                      {invoices.byProduct.length === 0 && <tr><td colSpan={4} className="py-3 text-[var(--ec-muted)]">Nenhuma NF chegou nesse período.</td></tr>}
                    </tbody>
                  </table>
                </div>
              </section>

              <ChartCard title="NFs por semana (últimas 8)" subtitle="Notas que chegaram, por status de entrada"
                legend={<Legend items={[
                  { label: 'Deram entrada', color: PBI.teal },
                  { label: 'Aguardando', color: '#F2C811' },
                ]} />}>
                <StackedColumns bottomColor={PBI.teal} topColor="#F2C811"
                  formatAxis={(v) => String(Math.round(v))}
                  data={invoices.weekly.map((w: any) => ({
                    label: dateBR(w.weekStart),
                    bottom: w.entered,
                    top: w.arrived - w.entered,
                    tip: [
                      { color: PBI.teal, label: 'Deram entrada', value: String(w.entered) },
                      { color: '#F2C811', label: 'Aguardando', value: String(w.arrived - w.entered) },
                      { color: PBI.blue, label: 'Valor entrado', value: brl(w.value) },
                    ],
                  }))} />
              </ChartCard>
            </div>

            <ChartCard title="Valor que deu entrada por semana" subtitle="Últimas 8 semanas (R$)"
              legend={<Legend items={[{ label: 'Valor entrado', color: PBI.blue, line: true }]} />}>
              <AreaLine color={PBI.blue} formatAxis={compactBRL}
                data={invoices.weekly.map((w: any) => ({
                  label: dateBR(w.weekStart),
                  value: w.value,
                  tipLabel: 'Valor entrado',
                  tipValue: brl(w.value),
                }))} />
            </ChartCard>

            <section className={cardCls}>
              <h2 className="text-[13px] font-semibold">Registrar NF que chegou</h2>
              <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                <input className={inputCls} placeholder="Número da NF" value={invForm.number} onChange={(e) => setInvForm({ ...invForm, number: e.target.value })} />
                <select className={inputCls} value={invForm.supplierId} onChange={(e) => setInvForm({ ...invForm, supplierId: e.target.value })}>
                  <option value="">Fornecedor…</option>
                  {meta.suppliers.map((s: any) => <option key={s.id} value={s.id}>{s.name}</option>)}
                </select>
                <input type="date" className={inputCls} value={invForm.arrivedAt} onChange={(e) => setInvForm({ ...invForm, arrivedAt: e.target.value })} />
                <select className={inputCls} value={invForm.orderId} onChange={(e) => setInvForm({ ...invForm, orderId: e.target.value })}>
                  <option value="">Sem pedido vinculado</option>
                  {orders.filter((o: any) => o.status !== 'recebido' && o.status !== 'cancelado').map((o: any) => (
                    <option key={o.id} value={o.id}>PC-{o.number} · {o.itemName}</option>
                  ))}
                </select>
              </div>
              {invForm.items.map((line, idx) => (
                <div key={idx} className="mt-2 grid gap-2 sm:grid-cols-4">
                  <select className={`${inputCls} sm:col-span-2`} value={line.itemId} onChange={(e) => {
                    const item = meta.items.find((i: any) => i.id === e.target.value)
                    const items = [...invForm.items]
                    items[idx] = { ...line, itemId: e.target.value, unitPrice: item ? String(item.avgCost) : line.unitPrice }
                    setInvForm({ ...invForm, items })
                  }}>
                    <option value="">Produto da NF…</option>
                    {meta.items.map((i: any) => <option key={i.id} value={i.id}>{i.name}</option>)}
                  </select>
                  <input className={inputCls} type="number" placeholder="Quantidade" value={line.qty} onChange={(e) => {
                    const items = [...invForm.items]; items[idx] = { ...line, qty: e.target.value }; setInvForm({ ...invForm, items })
                  }} />
                  <div className="flex gap-2">
                    <input className={inputCls} type="number" step="0.01" placeholder="Valor unit. (R$)" value={line.unitPrice} onChange={(e) => {
                      const items = [...invForm.items]; items[idx] = { ...line, unitPrice: e.target.value }; setInvForm({ ...invForm, items })
                    }} />
                    {invForm.items.length > 1 && (
                      <button onClick={() => setInvForm({ ...invForm, items: invForm.items.filter((_, i) => i !== idx) })}
                        className="shrink-0 rounded-[2px] bg-[var(--ec-surface2)] px-3 font-bold">✕</button>
                    )}
                  </div>
                </div>
              ))}
              <div className="mt-3 flex flex-wrap gap-2">
                <button onClick={() => setInvForm({ ...invForm, items: [...invForm.items, { itemId: '', qty: '', unitPrice: '' }] })}
                  className="rounded-[2px] bg-[var(--ec-surface2)] px-4 py-2.5 font-bold">+ Adicionar item</button>
                <button onClick={submitInvoice} className="rounded-[2px] bg-[#0F6CBD] px-3 py-1.5 text-[13px] font-semibold text-white">
                  Registrar NF{invForm.items.some((l) => l.qty && l.unitPrice)
                    ? ` · ${brl(invForm.items.reduce((s, l) => s + (Number(l.qty) || 0) * (Number(l.unitPrice) || 0), 0))}` : ''}
                </button>
              </div>
              <p className="mt-2 text-xs text-[var(--ec-muted)]">A NF nasce “aguardando entrada”; o estoque só entra quando você clicar em “Dar entrada” na lista abaixo.</p>
            </section>

            <section className="grid gap-3 sm:grid-cols-2">
              {invoices.invoices.map((inv: any) => (
                <article key={inv.id} className={`${cardCls} ${inv.status === 'aguardando_entrada' ? 'border-amber-400' : ''}`}>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-xs font-bold text-[var(--ec-muted)]">chegou {dateBR(inv.arrivedAt)}{inv.orderNumber ? ` · PC-${inv.orderNumber}` : ''}</p>
                      <h3 className="text-[13px] font-semibold leading-snug">NF {inv.number}</h3>
                      <p className="text-xs text-[var(--ec-muted)]">{inv.supplierName}</p>
                    </div>
                    <span className={`shrink-0 rounded-[2px] px-2 py-1 text-xs font-semibold ${INVOICE_COLOR[inv.status]}`}>{INVOICE_LABEL[inv.status]}</span>
                  </div>
                  <p className="mt-2 text-sm">{inv.items.length} {inv.items.length === 1 ? 'item' : 'itens'} · <strong>{brl(inv.total)}</strong></p>
                  {inv.enteredAt && <p className="text-xs text-[var(--ec-muted)]">entrada lançada em {dateBR(inv.enteredAt)}</p>}
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button onClick={() => setOpenInvoice(openInvoice === inv.id ? '' : inv.id)}
                      className="rounded-[2px] bg-[var(--ec-surface2)] px-3 py-2 text-sm font-bold">
                      {openInvoice === inv.id ? 'Esconder itens' : 'Ver itens'}
                    </button>
                    {inv.status === 'aguardando_entrada' && (
                      <button onClick={() => enterInvoice(inv)} className="rounded-[2px] bg-emerald-600 px-3 py-2 text-sm font-bold text-white">
                        Dar entrada no estoque
                      </button>
                    )}
                  </div>
                  {openInvoice === inv.id && (
                    <ul className="mt-3 divide-y divide-[var(--ec-border)] text-sm">
                      {inv.items.map((line: any, i: number) => (
                        <li key={i} className="flex flex-wrap justify-between gap-2 py-2">
                          <span>{line.itemName}</span>
                          <span>{num(line.qty)} {line.unit} × {brl(line.unitPrice)} = <strong>{brl(line.total)}</strong></span>
                        </li>
                      ))}
                    </ul>
                  )}
                </article>
              ))}
              {invoices.invoices.length === 0 && <p className="text-[var(--ec-muted)]">Nenhuma nota fiscal nesse período.</p>}
            </section>
          </>
        )}

        <footer className="pb-6 pt-2 text-center text-xs text-[var(--ec-muted)]">
          Gestão de Estoque — projeto de Guilherme Broggio Sousa (Morgadoxss) · simulação com dados fictícios de compras e estoque de uma indústria de vidro.
        </footer>
      </main>
    </div>
  )
}
