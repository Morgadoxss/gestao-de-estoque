import { useCallback, useEffect, useMemo, useState } from 'react'
import { api } from './api'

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

type Tab = 'dashboard' | 'estoque' | 'movimentacoes' | 'compras'

export default function App() {
  const [tab, setTab] = useState<Tab>('dashboard')
  const [theme, setTheme] = useState(() => document.documentElement.classList.contains('dark') ? 'dark' : 'light')
  const [dash, setDash] = useState<any>(null)
  const [items, setItems] = useState<any[]>([])
  const [movements, setMovements] = useState<any[]>([])
  const [orders, setOrders] = useState<any[]>([])
  const [meta, setMeta] = useState<any>({ items: [], suppliers: [] })
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('')
  const [onlyBelow, setOnlyBelow] = useState(false)
  const [movType, setMovType] = useState('')
  const [movDays, setMovDays] = useState('30')
  const [orderStatus, setOrderStatus] = useState('')

  const [movForm, setMovForm] = useState({ itemId: '', type: 'entrada', qty: '', reason: '' })
  const [orderForm, setOrderForm] = useState({ supplierId: '', itemId: '', qty: '', unitPrice: '' })

  const load = useCallback(async () => {
    try {
      const [d, it, mv, od, mt] = await Promise.all([
        api.dashboard(),
        api.items(`?search=${encodeURIComponent(search)}&category=${category}${onlyBelow ? '&belowMin=1' : ''}`),
        api.movements(`?type=${movType}&days=${movDays}`),
        api.orders(orderStatus ? `?status=${orderStatus}` : ''),
        api.meta(),
      ])
      setDash(d); setItems(it.items); setMovements(mv.movements); setOrders(od.orders); setMeta(mt)
      setError('')
    } catch (e: any) { setError(e.message) }
  }, [search, category, onlyBelow, movType, movDays, orderStatus])

  useEffect(() => { load() }, [load])

  const toggleTheme = () => {
    const next = theme === 'dark' ? 'light' : 'dark'
    setTheme(next)
    document.documentElement.classList.toggle('dark', next === 'dark')
    try { localStorage.setItem('estoquecerto-theme', next) } catch {}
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

  const suggestPurchase = (item: any) => {
    setTab('compras')
    setOrderForm({ supplierId: '', itemId: item.id, qty: String(Math.ceil(item.minStock * 1.5 - item.balance)), unitPrice: String(item.avgCost) })
    flash(`${item.name} está abaixo do mínimo — pedido sugerido já preenchido, é só escolher o fornecedor.`)
  }

  const chartMax = useMemo(() => Math.max(1, ...(dash?.chart || []).flatMap((c: any) => [c.entradas, c.saidas])), [dash])
  const inputCls = 'w-full rounded-lg border border-[var(--ec-border)] bg-[var(--ec-surface)] px-3 py-2.5 text-sm text-[var(--ec-text)]'
  const cardCls = 'rounded-2xl border border-[var(--ec-border)] bg-[var(--ec-surface)] p-4 shadow-sm'

  return (
    <div className="min-h-screen bg-[var(--ec-bg)] text-[var(--ec-text)]">
      <header className="sticky top-0 z-20 border-b border-[var(--ec-border)] bg-[var(--ec-surface)]">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-3 py-3 sm:px-4">
          <div className="flex items-center gap-2">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#2563EB] text-sm font-extrabold text-white">E$</span>
            <div>
              <h1 className="text-lg font-extrabold leading-tight sm:text-xl">EstoqueCerto</h1>
              <p className="hidden text-xs text-[var(--ec-muted)] sm:block">Compras e estoque — indústria de vidro</p>
            </div>
          </div>
          <button onClick={toggleTheme} className="rounded-full border border-[var(--ec-border)] px-3 py-2 text-sm font-bold">
            {theme === 'dark' ? '☀️ Claro' : '🌙 Escuro'}
          </button>
        </div>
        <nav className="mx-auto flex max-w-6xl gap-1 overflow-x-auto px-3 pb-2 sm:px-4">
          {([['dashboard', 'Dashboard'], ['estoque', 'Estoque'], ['movimentacoes', 'Movimentações'], ['compras', 'Compras']] as [Tab, string][]).map(([t, label]) => (
            <button key={t} onClick={() => setTab(t)}
              className={`shrink-0 rounded-full px-4 py-2 text-sm font-bold ${tab === t ? 'bg-[#2563EB] text-white' : 'bg-[var(--ec-surface2)] text-[var(--ec-muted)]'}`}>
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
            <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              {[
                ['Valor em estoque', brl(dash.stockValue), `${dash.totalItems} itens cadastrados`],
                ['Abaixo do mínimo', String(dash.belowMin.length), dash.belowMin.length ? 'precisa comprar' : 'tudo ok'],
                ['Compras do mês', brl(dash.purchasesMonth), `${dash.purchasesMonthCount} pedidos`],
                ['Entradas x saídas (mês)', `${brl(dash.entriesMonthValue)} / ${brl(dash.exitsMonthValue)}`, 'recebimento x expedição+e-commerce'],
              ].map(([label, value, sub]) => (
                <div key={label} className={cardCls}>
                  <p className="text-xs font-bold uppercase tracking-wide text-[var(--ec-muted)]">{label}</p>
                  <p className="mt-1 text-xl font-extrabold sm:text-2xl">{value}</p>
                  <p className="text-xs text-[var(--ec-muted)]">{sub}</p>
                </div>
              ))}
            </section>

            {dash.belowMin.length > 0 && (
              <section className={`${cardCls} border-amber-300`}>
                <h2 className="font-extrabold">⚠️ Abaixo do estoque mínimo</h2>
                <ul className="mt-2 divide-y divide-[var(--ec-border)]">
                  {dash.belowMin.map((i: any) => (
                    <li key={i.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                      <span><strong>{i.name}</strong><br /><span className="text-[var(--ec-muted)]">saldo {num(i.balance)} {i.unit} · mínimo {num(i.minStock)} {i.unit} · faltam {num(i.missing)} {i.unit}</span></span>
                      <button onClick={() => suggestPurchase(i)} className="rounded-lg bg-[#2563EB] px-3 py-2 font-bold text-white">Sugerir compra</button>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            <section className={cardCls}>
              <h2 className="font-extrabold">Movimentação dos últimos 14 dias (R$)</h2>
              <p className="text-xs text-[var(--ec-muted)]"><span className="font-bold text-emerald-600">■ entradas</span> · <span className="font-bold text-[#2563EB]">■ saídas</span></p>
              <div className="mt-3 flex h-36 items-end gap-1 sm:gap-2">
                {dash.chart.map((c: any) => (
                  <div key={c.date} className="flex flex-1 flex-col items-center gap-1" title={`${dateBR(c.date)} — entradas ${brl(c.entradas)} · saídas ${brl(c.saidas)}`}>
                    <div className="flex h-28 w-full items-end justify-center gap-0.5">
                      <div className="w-2 rounded-t bg-emerald-500 sm:w-3" style={{ height: `${Math.max(2, (c.entradas / chartMax) * 100)}%` }} />
                      <div className="w-2 rounded-t bg-[#2563EB] sm:w-3" style={{ height: `${Math.max(2, (c.saidas / chartMax) * 100)}%` }} />
                    </div>
                    <span className="text-[10px] text-[var(--ec-muted)]">{dateBR(c.date)}</span>
                  </div>
                ))}
              </div>
            </section>

            <div className="grid gap-4 lg:grid-cols-2">
              <section className={cardCls}>
                <h2 className="font-extrabold">Itens mais movimentados no mês</h2>
                <ul className="mt-2 space-y-2 text-sm">
                  {dash.topItems.map((t: any) => (
                    <li key={t.item.id} className="flex justify-between gap-2">
                      <span>{t.item.name}</span><strong>{num(t.qty)} {t.item.unit}</strong>
                    </li>
                  ))}
                </ul>
              </section>
              <section className={cardCls}>
                <h2 className="font-extrabold">Pedidos aguardando recebimento</h2>
                {dash.awaitingOrders.length === 0 && <p className="mt-2 text-sm text-[var(--ec-muted)]">Nenhum pedido a caminho.</p>}
                <ul className="mt-2 space-y-2 text-sm">
                  {dash.awaitingOrders.map((o: any) => (
                    <li key={o.id} className="flex flex-wrap justify-between gap-2">
                      <span><strong>PC-{o.number}</strong> · {meta.items.find((i: any) => i.id === o.itemId)?.name}</span>
                      <span className="text-[var(--ec-muted)]">previsão {dateBR(o.expectedAt)} · {brl(o.total)}</span>
                    </li>
                  ))}
                </ul>
              </section>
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
                    <div className={`h-full ${i.belowMin ? 'bg-amber-500' : 'bg-[#2563EB]'}`} style={{ width: `${Math.min(100, (i.balance / (i.minStock * 2)) * 100)}%` }} />
                  </div>
                  {i.belowMin && <button onClick={() => suggestPurchase(i)} className="mt-3 w-full rounded-lg bg-[#2563EB] py-2 font-bold text-white">Sugerir compra</button>}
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
                <button onClick={submitMovement} className="rounded-lg bg-[#2563EB] py-2.5 font-extrabold text-white">Registrar</button>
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
                      <strong className={m.type === 'entrada' ? 'text-emerald-600' : m.type === 'ajuste' ? 'text-amber-600' : 'text-[#2563EB]'}>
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
                <button onClick={submitOrder} className="rounded-lg bg-[#2563EB] py-2.5 font-extrabold text-white">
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

        <footer className="pb-6 pt-2 text-center text-xs text-[var(--ec-muted)]">
          EstoqueCerto — simulação com dados fictícios de compras e estoque de uma indústria de vidro.
        </footer>
      </main>
    </div>
  )
}
