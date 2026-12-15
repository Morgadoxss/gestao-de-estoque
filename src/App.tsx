import { useCallback, useEffect, useState } from 'react'
import { api } from './api'
import {
  AreaLine, CARD_CLS, CATEGORY_COLORS, ChartCard, Donut, GroupedColumnsLine,
  KpiCard, Legend, PBI, PBI_PALETTE, RankedBars, StackedColumns, compactBRL, pctChange,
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

  const inputCls = 'w-full rounded-lg border border-[var(--ec-border)] bg-[var(--ec-surface)] px-3 py-2.5 text-sm text-[var(--ec-text)]'
  const cardCls = CARD_CLS
  // séries derivadas p/ os gráficos estilo Power BI
  const prev = dash?.previous
  const cur14 = dash?.current14
  const chartData = (dash?.chart || []).map((c: any) => ({ label: dateBR(c.date), a: c.entradas, b: c.saidas }))
  const stockSpark: number[] = []
  if (dash?.chart) {
    let acc = dash.stockValue - dash.chart.reduce((s: number, c: any) => s + (c.entradas - c.saidas), 0)
    stockSpark.push(acc)
    for (const c of dash.chart) { acc += c.entradas - c.saidas; stockSpark.push(acc) }
  }
  const supplierTotal = (dash?.purchasesBySupplier || []).reduce((s: number, r: any) => s + r.total, 0)

  return (
    <div className="min-h-screen bg-[var(--ec-bg)] text-[var(--ec-text)]">
      <header className="sticky top-0 z-20 border-b border-[var(--ec-border)] bg-[var(--ec-surface)]">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-3 py-3 sm:px-4">
          <div className="flex items-center gap-2">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-gradient-to-br from-[#118DFF] to-[#0F9B8E] text-sm font-extrabold text-white shadow-sm">E$</span>
            <div>
              <h1 className="text-lg font-extrabold leading-tight sm:text-xl">Gestão de Estoque</h1>
              <p className="hidden text-xs text-[var(--ec-muted)] sm:block">Compras e estoque — indústria de vidro</p>
            </div>
          </div>
          <button onClick={toggleTheme} className="rounded-full border border-[var(--ec-border)] px-3 py-2 text-sm font-bold">
            {theme === 'dark' ? '☀️ Claro' : '🌙 Escuro'}
          </button>
        </div>
        <nav className="mx-auto flex max-w-6xl gap-1 overflow-x-auto px-3 pb-2 sm:px-4">
          {([['dashboard', 'Dashboard'], ['estoque', 'Estoque'], ['movimentacoes', 'Movimentações'], ['compras', 'Compras'], ['notas', 'Notas fiscais']] as [Tab, string][]).map(([t, label]) => (
            <button key={t} onClick={() => setTab(t)}
              className={`shrink-0 rounded-full px-4 py-2 text-sm font-bold ${tab === t ? 'bg-[#0F6CBD] text-white' : 'bg-[var(--ec-surface2)] text-[var(--ec-muted)]'}`}>
              {label}
            </button>
          ))}
        </nav>
      </header>

      <main className="mx-auto max-w-6xl space-y-4 px-3 py-4 sm:px-4">
        {error && <div className="rounded-xl bg-rose-100 px-4 py-3 text-sm font-semibold text-rose-800">{error}<button className="ml-3 underline" onClick={() => setError('')}>fechar</button></div>}
        {notice && <div className="rounded-xl bg-emerald-100 px-4 py-3 text-sm font-semibold text-emerald-800">{notice}</div>}
        {!dash && !error && <p className="py-10 text-center text-[var(--ec-muted)]">Carregando…</p>}

        {dash && tab === 'dashboard' && (
          <>
            <section className="grid grid-cols-2 gap-3 lg:grid-cols-5">
              <KpiCard label="Valor em estoque" value={brl(dash.stockValue)}
                sub={`${dash.totalItems} itens cadastrados`} color={PBI.blue}
                delta={prev ? pctChange(dash.stockValue, prev.stockValue) : null}
                deltaLabel="vs 14 dias atrás" spark={stockSpark} />
              <KpiCard label="Compras do mês" value={brl(dash.purchasesMonth)}
                sub={`${dash.purchasesMonthCount} pedidos`} color={PBI.orange}
                delta={prev && cur14 ? pctChange(cur14.purchases, prev.purchases) : null}
                deltaLabel="14d vs 14d anteriores" spark={dash.purchasesDaily} />
              <KpiCard label="Entradas do mês" value={brl(dash.entriesMonthValue)}
                sub="recebimento de mercadoria" color={PBI.teal}
                delta={prev && cur14 ? pctChange(cur14.entriesValue, prev.entriesValue) : null}
                deltaLabel="14d vs 14d anteriores" spark={chartData.map((c: any) => c.a)} />
              <KpiCard label="Saídas do mês" value={brl(dash.exitsMonthValue)}
                sub="expedição + e-commerce" color={PBI.purple}
                delta={prev && cur14 ? pctChange(cur14.exitsValue, prev.exitsValue) : null}
                deltaLabel="14d vs 14d anteriores" spark={chartData.map((c: any) => c.b)} />
              <KpiCard label="Abaixo do mínimo" value={String(dash.belowMin.length)}
                sub={dash.belowMin.length ? 'precisa comprar' : 'tudo ok'}
                color={dash.belowMin.length ? PBI.red : PBI.green} />
            </section>

            {dash.invoicesMonth && (
              <section className={`${cardCls} flex flex-wrap items-center justify-between gap-3`}>
                <div>
                  <h2 className="font-extrabold">🧾 Notas fiscais de entrada — mês</h2>
                  <p className="mt-1 text-sm text-[var(--ec-muted)]">
                    Chegaram <strong className="text-[var(--ec-text)]">{dash.invoicesMonth.arrived}</strong> ·{' '}
                    entrada lançada <strong className="text-emerald-600">{dash.invoicesMonth.entered}</strong> ({brl(dash.invoicesMonth.enteredValue)}) ·{' '}
                    aguardando <strong className={dash.invoicesMonth.awaiting ? 'text-amber-600' : ''}>{dash.invoicesMonth.awaiting}</strong>
                  </p>
                </div>
                <button onClick={() => setTab('notas')} className="rounded-lg bg-[#0F6CBD] px-4 py-2.5 font-bold text-white">Ver levantamento</button>
              </section>
            )}

            {dash.belowMin.length > 0 && (
              <section className={`${cardCls} border-amber-300`}>
                <h2 className="font-extrabold">⚠️ Abaixo do estoque mínimo</h2>
                <ul className="mt-2 divide-y divide-[var(--ec-border)]">
                  {dash.belowMin.map((i: any) => (
                    <li key={i.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                      <span><strong>{i.name}</strong><br /><span className="text-[var(--ec-muted)]">saldo {num(i.balance)} {i.unit} · mínimo {num(i.minStock)} {i.unit} · faltam {num(i.missing)} {i.unit}</span></span>
                      <button onClick={() => suggestPurchase(i)} className="rounded-lg bg-[#0F6CBD] px-3 py-2 font-bold text-white">Sugerir compra</button>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            <ChartCard title="Entradas x saídas — últimos 14 dias" subtitle="Valor movimentado por dia (R$)"
              legend={<Legend items={[
                { label: 'Entradas', color: PBI.teal },
                { label: 'Saídas', color: PBI.blue },
                { label: 'Líquido do dia', color: PBI.purple, line: true },
              ]} />}>
              <GroupedColumnsLine data={chartData}
                aName="Entradas" bName="Saídas" lineName="Líquido"
                aColor={PBI.teal} bColor={PBI.blue} lineColor={PBI.purple}
                format={brl} formatAxis={compactBRL} />
            </ChartCard>

            <div className="grid gap-4 lg:grid-cols-2">
              <ChartCard title="Valor em estoque por categoria" subtitle="Saldo × custo médio de cada item">
                <Donut centerLabel="em estoque" format={brl}
                  data={(dash.stockByCategory || []).map((r: any, i: number) => ({
                    label: CATEGORIES[r.category] || r.category,
                    value: r.value,
                    color: CATEGORY_COLORS[r.category] || PBI_PALETTE[i % PBI_PALETTE.length],
                    sub: `${r.items} ${r.items === 1 ? 'item' : 'itens'}`,
                  }))} />
              </ChartCard>
              <ChartCard title="Itens mais movimentados no mês" subtitle="Quantidade total movimentada (entradas + saídas)">
                <RankedBars colorful data={dash.topItems.map((t: any) => ({
                  label: t.item.name,
                  sub: `${CATEGORIES[t.item.category]} · ${brl(t.qty * t.item.avgCost)} movimentados`,
                  value: t.qty,
                  display: `${num(t.qty)} ${t.item.unit}`,
                  title: `${t.item.name}: ${num(t.qty)} ${t.item.unit} (${brl(t.qty * t.item.avgCost)})`,
                }))} />
              </ChartCard>
            </div>

            <div className="grid gap-4 lg:grid-cols-2">
              <ChartCard title="Compras por fornecedor" subtitle="Últimos 30 dias · pedidos não cancelados">
                <RankedBars colorful data={(dash.purchasesBySupplier || []).map((s: any) => ({
                  label: s.supplierName.replace(' (fictícia)', ''),
                  sub: `${s.count} ${s.count === 1 ? 'pedido' : 'pedidos'}${supplierTotal ? ` · ${Math.round((s.total / supplierTotal) * 100)}% do total` : ''}`,
                  value: s.total,
                  display: brl(s.total),
                  title: `${s.supplierName}: ${brl(s.total)} em ${s.count} pedidos`,
                }))} />
              </ChartCard>
              <ChartCard title="Pedidos aguardando recebimento" subtitle="Aprovados ou a caminho">
                {dash.awaitingOrders.length === 0 && <p className="mt-2 text-sm text-[var(--ec-muted)]">Nenhum pedido a caminho.</p>}
                <ul className="mt-2 space-y-2 text-sm">
                  {dash.awaitingOrders.map((o: any) => (
                    <li key={o.id} className="flex flex-wrap justify-between gap-2">
                      <span><strong>PC-{o.number}</strong> · {meta.items.find((i: any) => i.id === o.itemId)?.name}</span>
                      <span className="text-[var(--ec-muted)]">previsão {dateBR(o.expectedAt)} · {brl(o.total)}</span>
                    </li>
                  ))}
                </ul>
              </ChartCard>
            </div>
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
                      <h3 className="font-extrabold leading-snug">{i.name}</h3>
                    </div>
                    {i.belowMin && <span className="shrink-0 rounded-full bg-amber-100 px-2 py-1 text-xs font-extrabold text-amber-800">ABAIXO DO MÍN.</span>}
                  </div>
                  <p className="mt-2 text-2xl font-extrabold">{num(i.balance)} <span className="text-sm font-bold text-[var(--ec-muted)]">{i.unit}</span></p>
                  <p className="text-xs text-[var(--ec-muted)]">mínimo {num(i.minStock)} {i.unit} · custo médio {brl(i.avgCost)}/{i.unit} · em estoque {brl(i.stockValue)}</p>
                  <div className="mt-2 h-2 overflow-hidden rounded-full bg-[var(--ec-surface2)]">
                    <div className={`h-full ${i.belowMin ? 'bg-amber-500' : 'bg-[#0F6CBD]'}`} style={{ width: `${Math.min(100, (i.balance / (i.minStock * 2)) * 100)}%` }} />
                  </div>
                  {i.belowMin && <button onClick={() => suggestPurchase(i)} className="mt-3 w-full rounded-lg bg-[#0F6CBD] py-2 font-bold text-white">Sugerir compra</button>}
                </article>
              ))}
              {items.length === 0 && <p className="text-[var(--ec-muted)]">Nenhum item com esse filtro.</p>}
            </section>
          </>
        )}

        {tab === 'movimentacoes' && (
          <>
            <section className={cardCls}>
              <h2 className="font-extrabold">Registrar movimentação</h2>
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
                <button onClick={submitMovement} className="rounded-lg bg-[#0F6CBD] py-2.5 font-extrabold text-white">Registrar</button>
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
              <h2 className="font-extrabold">Novo pedido de compra</h2>
              <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
                <select className={inputCls} value={orderForm.itemId} onChange={(e) => {
                  const item = meta.items.find((i: any) => i.id === e.target.value)
                  setOrderForm({ ...orderForm, itemId: e.target.value, unitPrice: item ? String(item.avgCost) : orderForm.unitPrice })
                }}>
                  <option value="">Escolha o item…</option>
                  {meta.items.map((i: any) => <option key={i.id} value={i.id}>{i.name}{i.balance < i.minStock ? ' ⚠️' : ''}</option>)}
                </select>
                <select className={inputCls} value={orderForm.supplierId} onChange={(e) => setOrderForm({ ...orderForm, supplierId: e.target.value })}>
                  <option value="">Fornecedor…</option>
                  {meta.suppliers.map((s: any) => <option key={s.id} value={s.id}>{s.name} · {s.city} · {s.leadDays}d</option>)}
                </select>
                <input className={inputCls} type="number" placeholder="Quantidade" value={orderForm.qty} onChange={(e) => setOrderForm({ ...orderForm, qty: e.target.value })} />
                <input className={inputCls} type="number" step="0.01" placeholder="Preço unit. (R$)" value={orderForm.unitPrice} onChange={(e) => setOrderForm({ ...orderForm, unitPrice: e.target.value })} />
                <button onClick={submitOrder} className="rounded-lg bg-[#0F6CBD] py-2.5 font-extrabold text-white">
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
                      <h3 className="font-extrabold leading-snug">{o.itemName}</h3>
                      <p className="text-xs text-[var(--ec-muted)]">{o.supplierName}</p>
                    </div>
                    <span className={`shrink-0 rounded-full px-2 py-1 text-xs font-extrabold ${ORDER_COLOR[o.status]}`}>{ORDER_LABEL[o.status]}</span>
                  </div>
                  <p className="mt-2 text-sm">{num(o.qty)} {o.unit} × {brl(o.unitPrice)} = <strong>{brl(o.total)}</strong></p>
                  <p className="text-xs text-[var(--ec-muted)]">previsão {dateBR(o.expectedAt)}{o.receivedAt ? ` · recebido ${dateBR(o.receivedAt)}` : ''}</p>
                  {o.status !== 'recebido' && o.status !== 'cancelado' && (
                    <div className="mt-3 flex flex-wrap gap-2">
                      {o.status === 'pendente' && <button onClick={() => changeOrderStatus(o.id, 'aprovado')} className="rounded-lg bg-sky-600 px-3 py-2 text-sm font-bold text-white">Aprovar</button>}
                      {o.status === 'aprovado' && <button onClick={() => changeOrderStatus(o.id, 'aguardando_entrega')} className="rounded-lg bg-violet-600 px-3 py-2 text-sm font-bold text-white">Marcar a caminho</button>}
                      <button onClick={() => changeOrderStatus(o.id, 'recebido')} className="rounded-lg bg-emerald-600 px-3 py-2 text-sm font-bold text-white">Receber (entra no estoque)</button>
                      <button onClick={() => changeOrderStatus(o.id, 'cancelado')} className="rounded-lg bg-[var(--ec-surface2)] px-3 py-2 text-sm font-bold">Cancelar</button>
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
              <h2 className="font-extrabold">Levantamento de notas fiscais de entrada</h2>
              <p className="text-xs text-[var(--ec-muted)]">Só entrada: quantas NFs chegaram, de quais produtos, quanto chegou e quantas já deram entrada no estoque.</p>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                {([['week', 'Semana atual'], ['month', 'Mês atual'], ['custom', 'Período']] as [string, string][]).map(([p, label]) => (
                  <button key={p} onClick={() => setInvPeriod(p)}
                    className={`rounded-full px-4 py-2 text-sm font-bold ${invPeriod === p ? 'bg-[#0F6CBD] text-white' : 'bg-[var(--ec-surface2)] text-[var(--ec-muted)]'}`}>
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
                <h2 className="font-extrabold">Quanto chegou de cada produto</h2>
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
                            <span className="mt-1 block h-1.5 w-full max-w-40 overflow-hidden rounded-full bg-[var(--ec-surface2)]">
                              <span className="block h-full rounded-full"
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
              <h2 className="font-extrabold">Registrar NF que chegou</h2>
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
                        className="shrink-0 rounded-lg bg-[var(--ec-surface2)] px-3 font-bold">✕</button>
                    )}
                  </div>
                </div>
              ))}
              <div className="mt-3 flex flex-wrap gap-2">
                <button onClick={() => setInvForm({ ...invForm, items: [...invForm.items, { itemId: '', qty: '', unitPrice: '' }] })}
                  className="rounded-lg bg-[var(--ec-surface2)] px-4 py-2.5 font-bold">+ Adicionar item</button>
                <button onClick={submitInvoice} className="rounded-lg bg-[#0F6CBD] px-4 py-2.5 font-extrabold text-white">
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
                      <h3 className="font-extrabold leading-snug">NF {inv.number}</h3>
                      <p className="text-xs text-[var(--ec-muted)]">{inv.supplierName}</p>
                    </div>
                    <span className={`shrink-0 rounded-full px-2 py-1 text-xs font-extrabold ${INVOICE_COLOR[inv.status]}`}>{INVOICE_LABEL[inv.status]}</span>
                  </div>
                  <p className="mt-2 text-sm">{inv.items.length} {inv.items.length === 1 ? 'item' : 'itens'} · <strong>{brl(inv.total)}</strong></p>
                  {inv.enteredAt && <p className="text-xs text-[var(--ec-muted)]">entrada lançada em {dateBR(inv.enteredAt)}</p>}
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button onClick={() => setOpenInvoice(openInvoice === inv.id ? '' : inv.id)}
                      className="rounded-lg bg-[var(--ec-surface2)] px-3 py-2 text-sm font-bold">
                      {openInvoice === inv.id ? 'Esconder itens' : 'Ver itens'}
                    </button>
                    {inv.status === 'aguardando_entrada' && (
                      <button onClick={() => enterInvoice(inv)} className="rounded-lg bg-emerald-600 px-3 py-2 text-sm font-bold text-white">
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
          Gestão de Estoque — simulação com dados fictícios de compras e estoque de uma indústria de vidro.
        </footer>
      </main>
    </div>
  )
}
