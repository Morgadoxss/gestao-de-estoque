// Visuais estilo relatório Power BI: retângulos brancos de borda fina sobre
// canvas cinza, título pequeno no canto superior esquerdo, grade horizontal
// leve, eixos com valores formatados, legenda no topo e rótulos de dados.
// Sem gradiente, sem canto arredondado, sem enfeite — SVG/CSS próprios.
import { ReactNode, useState } from 'react'

export const PBI = {
  blue: '#118DFF',
  teal: '#0F9B8E',
  orange: '#E66C37',
  purple: '#744EC2',
  darkPurple: '#6B007B',
  pink: '#E044A7',
  yellow: '#D9B300',
  red: '#D64550',
  navy: '#12239E',
  green: '#1AAB40',
}
export const PBI_PALETTE = [
  PBI.blue, PBI.orange, PBI.purple, PBI.teal, PBI.pink,
  PBI.yellow, PBI.red, PBI.navy, PBI.green, PBI.darkPurple,
]
export const CATEGORY_COLORS: Record<string, string> = {
  'Materia-prima': PBI.blue,
  Embalagem: PBI.orange,
  Expedicao: PBI.purple,
  'E-commerce': PBI.teal,
  Outros: PBI.yellow,
}

export const CARD_CLS =
  'rounded-[2px] border border-[var(--ec-border)] bg-[var(--ec-surface)] p-3 ' +
  'shadow-[0_1px_2px_rgba(0,0,0,0.05)]'

export const compactBRL = (v: number) => {
  const sign = v < 0 ? '−' : ''
  const a = Math.abs(v)
  if (a >= 1_000_000)
    return `${sign}R$ ${(a / 1_000_000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} mi`
  if (a >= 1_000) return `${sign}R$ ${Math.round(a / 1_000).toLocaleString('pt-BR')} mil`
  return `${sign}R$ ${Math.round(a)}`
}
export const pctChange = (current: number, previous: number): number | null =>
  previous === 0 ? null : ((current - previous) / Math.abs(previous)) * 100
const fmtPct = (v: number) =>
  `${Math.abs(v).toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%`

// ---------- infra ----------
function niceScale(min: number, max: number, count = 4) {
  if (min === max) max = min + 1
  const step0 = (max - min) / count
  const mag = 10 ** Math.floor(Math.log10(step0))
  const norm = step0 / mag
  const step = (norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 2.5 ? 2.5 : norm <= 5 ? 5 : 10) * mag
  const lo = Math.floor(min / step) * step
  const hi = Math.ceil(max / step) * step
  const ticks: number[] = []
  for (let v = lo; v <= hi + step / 2; v += step) ticks.push(Math.round(v * 100) / 100)
  return { lo, hi, ticks }
}

const AXIS_TXT = 'fill-[var(--ec-muted)]'
const GRID = 'stroke-[var(--ec-grid)]'

// Dica de ferramenta do Power BI: caixa branca, borda fina, texto escuro.
function Tip({ x, y, children }: { x: number; y: number; children: ReactNode }) {
  return (
    <div
      className="pointer-events-none absolute z-10 whitespace-nowrap rounded-[2px] border border-[var(--ec-border)] bg-[var(--ec-surface)] px-2 py-1.5 text-[11px] text-[var(--ec-text)] shadow-[0_2px_8px_rgba(0,0,0,0.14)]"
      style={{
        left: `${Math.min(84, Math.max(16, x))}%`,
        top: `${y}%`,
        transform: 'translate(-50%, calc(-100% - 8px))',
      }}
    >
      {children}
    </div>
  )
}

function TipRow({ color, label, value }: { color: string; label: string; value: string }) {
  return (
    <div className="flex items-center gap-1.5">
      <span className="h-2 w-2 shrink-0" style={{ background: color }} />
      <span className="text-[var(--ec-muted)]">{label}</span>
      <span className="ml-auto pl-3 font-semibold [font-variant-numeric:tabular-nums]">{value}</span>
    </div>
  )
}

export function ChartCard({
  title, subtitle, legend, children, className = '',
}: {
  title: string; subtitle?: string; legend?: ReactNode; children: ReactNode; className?: string
}) {
  return (
    <section className={`${CARD_CLS} ${className}`}>
      <div className="mb-1 flex flex-wrap items-start justify-between gap-x-3 gap-y-0.5">
        <div className="min-w-0">
          <h2 className="text-[13px] font-semibold leading-snug">{title}</h2>
          {subtitle && <p className="text-[11px] leading-snug text-[var(--ec-muted)]">{subtitle}</p>}
        </div>
        {legend}
      </div>
      {children}
    </section>
  )
}

export function Legend({ items }: { items: { label: string; color: string; line?: boolean }[] }) {
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-[var(--ec-muted)]">
      {items.map((i) => (
        <span key={i.label} className="flex items-center gap-1.5">
          {i.line ? (
            <span className="relative h-[2px] w-4" style={{ background: i.color }}>
              <span
                className="absolute left-1/2 top-1/2 h-[6px] w-[6px] -translate-x-1/2 -translate-y-1/2 rounded-full border border-[var(--ec-surface)]"
                style={{ background: i.color }}
              />
            </span>
          ) : (
            <span className="h-2.5 w-2.5" style={{ background: i.color }} />
          )}
          {i.label}
        </span>
      ))}
    </div>
  )
}

// ---------- segmentador de dados (slicer) ----------
export function Slicer({
  title, value, options, onChange,
}: {
  title: string
  value: string
  options: { value: string; label: string }[]
  onChange: (v: string) => void
}) {
  return (
    <div className="min-w-0">
      <p className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-[var(--ec-muted)]">{title}</p>
      <div className="flex gap-1 overflow-x-auto pb-0.5" role="group" aria-label={title}>
        {options.map((o) => {
          const active = value === o.value
          return (
            <button key={o.value} onClick={() => onChange(o.value)} aria-pressed={active}
              className={`shrink-0 whitespace-nowrap rounded-[2px] border px-2.5 py-1 text-xs ${
                active
                  ? 'border-[#118DFF] bg-[var(--ec-slicer-sel)] font-semibold text-[var(--ec-accent-dark)]'
                  : 'border-[var(--ec-border)] bg-[var(--ec-surface)] text-[var(--ec-text)] hover:bg-[var(--ec-surface2)]'
              }`}>
              {o.label}
            </button>
          )
        })}
      </div>
    </div>
  )
}

// ---------- colunas agrupadas (entradas x saídas por dia) ----------
export interface GroupedDatum { label: string; a: number; b: number }
export function GroupedColumns({
  data, aName, bName, aColor, bColor, format, formatAxis,
}: {
  data: GroupedDatum[]
  aName: string; bName: string
  aColor: string; bColor: string
  format: (v: number) => string
  formatAxis: (v: number) => string
}) {
  const [hover, setHover] = useState<number | null>(null)
  const W = 680, H = 280, L = 64, R = 10, T = 22, B = 30
  const plotW = W - L - R, plotH = H - T - B
  const { hi, ticks } = niceScale(0, Math.max(1, ...data.flatMap((d) => [d.a, d.b])))
  const y = (v: number) => T + plotH - (v / hi) * plotH
  const slot = plotW / Math.max(1, data.length)
  const barW = Math.max(2, Math.min(18, slot * 0.34))
  const cx = (i: number) => L + slot * i + slot / 2
  const showLabels = data.length <= 14
  const labelEvery = data.length > 21 ? 3 : data.length > 14 ? 2 : 1

  return (
    <div className="relative" onMouseLeave={() => setHover(null)}>
      <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img"
        aria-label={`${aName} x ${bName} por dia`}>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={L} x2={W - R} y1={y(t)} y2={y(t)} className={GRID} strokeWidth="1" />
            <text x={L - 6} y={y(t) + 3.5} textAnchor="end" fontSize="11" className={AXIS_TXT}>
              {formatAxis(t)}
            </text>
          </g>
        ))}
        {data.map((d, i) => (
          <g key={i} opacity={hover === null || hover === i ? 1 : 0.45}>
            <rect x={cx(i) - barW - 0.75} y={y(d.a)} width={barW} height={Math.max(0, y(0) - y(d.a))} fill={aColor}>
              <title>{`${d.label} — ${aName}: ${format(d.a)}`}</title>
            </rect>
            <rect x={cx(i) + 0.75} y={y(d.b)} width={barW} height={Math.max(0, y(0) - y(d.b))} fill={bColor}>
              <title>{`${d.label} — ${bName}: ${format(d.b)}`}</title>
            </rect>
            {showLabels && d.a > 0 && (
              <text x={cx(i) - barW / 2 - 0.75} y={y(d.a) - 3} textAnchor="middle" fontSize="9.5"
                className="fill-[var(--ec-muted)]">{formatAxis(d.a).replace('R$ ', '')}</text>
            )}
            {showLabels && d.b > 0 && (
              <text x={cx(i) + barW / 2 + 0.75} y={y(d.b) - 3} textAnchor="middle" fontSize="9.5"
                className="fill-[var(--ec-muted)]">{formatAxis(d.b).replace('R$ ', '')}</text>
            )}
          </g>
        ))}
        <line x1={L} x2={W - R} y1={y(0)} y2={y(0)} className="stroke-[var(--ec-axis)]" strokeWidth="1" />
        {data.map((d, i) => i % labelEvery === 0 && (
          <text key={i} x={cx(i)} y={H - 10} textAnchor="middle" fontSize="11"
            className={hover === i ? 'fill-[var(--ec-text)] font-semibold' : AXIS_TXT}>
            {d.label}
          </text>
        ))}
        {data.map((d, i) => (
          <rect key={i} x={L + slot * i} y={T - 10} width={slot} height={plotH + 10} fill="transparent"
            onMouseEnter={() => setHover(i)} onClick={() => setHover(i)} />
        ))}
      </svg>
      {hover !== null && (
        <Tip x={(cx(hover) / W) * 100} y={(Math.min(y(data[hover].a), y(data[hover].b)) / H) * 100}>
          <div className="mb-0.5 font-semibold">{data[hover].label}</div>
          <TipRow color={aColor} label={aName} value={format(data[hover].a)} />
          <TipRow color={bColor} label={bName} value={format(data[hover].b)} />
        </Tip>
      )}
    </div>
  )
}

// compat: nome antigo usado antes do redesign
export const GroupedColumnsLine = GroupedColumns

// ---------- colunas empilhadas (NFs por semana) ----------
export interface StackedDatum { label: string; bottom: number; top: number; tip: { color: string; label: string; value: string }[] }
export function StackedColumns({
  data, bottomColor, topColor, formatAxis,
}: {
  data: StackedDatum[]; bottomColor: string; topColor: string; formatAxis: (v: number) => string
}) {
  const [hover, setHover] = useState<number | null>(null)
  const W = 680, H = 260, L = 40, R = 10, T = 22, B = 30
  const plotW = W - L - R, plotH = H - T - B
  const { hi, ticks } = niceScale(0, Math.max(1, ...data.map((d) => d.bottom + d.top)))
  const y = (v: number) => T + plotH - (v / hi) * plotH
  const slot = plotW / Math.max(1, data.length)
  const barW = Math.min(36, slot * 0.5)
  const cx = (i: number) => L + slot * i + slot / 2

  return (
    <div className="relative" onMouseLeave={() => setHover(null)}>
      <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label="Gráfico de colunas empilhadas">
        {ticks.map((t) => (
          <g key={t}>
            <line x1={L} x2={W - R} y1={y(t)} y2={y(t)} className={GRID} strokeWidth="1" />
            <text x={L - 6} y={y(t) + 3.5} textAnchor="end" fontSize="11" className={AXIS_TXT}>
              {formatAxis(t)}
            </text>
          </g>
        ))}
        {data.map((d, i) => {
          const total = d.bottom + d.top
          const x = cx(i) - barW / 2
          return (
            <g key={i} opacity={hover === null || hover === i ? 1 : 0.45}>
              {d.bottom > 0 && (
                <rect x={x} y={y(d.bottom)} width={barW} height={Math.max(0, y(0) - y(d.bottom))} fill={bottomColor} />
              )}
              {d.top > 0 && (
                <rect x={x} y={y(total)} width={barW} height={Math.max(0, y(d.bottom) - y(total))} fill={topColor} />
              )}
              {total > 0 && (
                <text x={cx(i)} y={y(total) - 4} textAnchor="middle" fontSize="11" fontWeight="600"
                  className="fill-[var(--ec-text)]">{total}</text>
              )}
              <text x={cx(i)} y={H - 10} textAnchor="middle" fontSize="11"
                className={hover === i ? 'fill-[var(--ec-text)] font-semibold' : AXIS_TXT}>{d.label}</text>
            </g>
          )
        })}
        <line x1={L} x2={W - R} y1={y(0)} y2={y(0)} className="stroke-[var(--ec-axis)]" strokeWidth="1" />
        {data.map((d, i) => (
          <rect key={i} x={L + slot * i} y={T - 10} width={slot} height={plotH + 10} fill="transparent"
            onMouseEnter={() => setHover(i)} onClick={() => setHover(i)} />
        ))}
      </svg>
      {hover !== null && (
        <Tip x={(cx(hover) / W) * 100} y={(y(data[hover].bottom + data[hover].top) / H) * 100}>
          <div className="mb-0.5 font-semibold">{data[hover].label}</div>
          {data[hover].tip.map((r) => <TipRow key={r.label} {...r} />)}
        </Tip>
      )}
    </div>
  )
}

// ---------- gráfico de linhas (segmentos retos, como o Power BI) ----------
export interface AreaDatum { label: string; value: number; tipLabel: string; tipValue: string }
export function AreaLine({
  data, color, formatAxis,
}: {
  data: AreaDatum[]; color: string; formatAxis: (v: number) => string
}) {
  const [hover, setHover] = useState<number | null>(null)
  const W = 680, H = 240, L = 64, R = 10, T = 18, B = 30
  const plotW = W - L - R, plotH = H - T - B
  const { hi, ticks } = niceScale(0, Math.max(1, ...data.map((d) => d.value)))
  const y = (v: number) => T + plotH - (v / hi) * plotH
  const x = (i: number) => L + (data.length <= 1 ? plotW / 2 : (i / (data.length - 1)) * plotW)
  const pts = data.map((d, i) => `${x(i)},${y(d.value)}`).join(' ')
  const slot = plotW / Math.max(1, data.length)

  return (
    <div className="relative" onMouseLeave={() => setHover(null)}>
      <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label="Gráfico de linhas">
        {ticks.map((t) => (
          <g key={t}>
            <line x1={L} x2={W - R} y1={y(t)} y2={y(t)} className={GRID} strokeWidth="1" />
            <text x={L - 6} y={y(t) + 3.5} textAnchor="end" fontSize="11" className={AXIS_TXT}>
              {formatAxis(t)}
            </text>
          </g>
        ))}
        <polygon points={`${x(0)},${y(0)} ${pts} ${x(data.length - 1)},${y(0)}`}
          fill={color} opacity="0.12" />
        <polyline points={pts} fill="none" stroke={color} strokeWidth="2" strokeLinejoin="round" />
        {hover !== null && (
          <line x1={x(hover)} x2={x(hover)} y1={T} y2={y(0)} className={GRID} strokeWidth="1" />
        )}
        {data.map((d, i) => (
          <circle key={i} cx={x(i)} cy={y(d.value)} r={hover === i ? 4.5 : 3} fill={color}
            className="stroke-[var(--ec-surface)]" strokeWidth="1.5">
            <title>{`${d.label} — ${d.tipLabel}: ${d.tipValue}`}</title>
          </circle>
        ))}
        <line x1={L} x2={W - R} y1={y(0)} y2={y(0)} className="stroke-[var(--ec-axis)]" strokeWidth="1" />
        {data.map((d, i) => (
          <text key={i} x={x(i)} y={H - 10} textAnchor="middle" fontSize="11"
            className={hover === i ? 'fill-[var(--ec-text)] font-semibold' : AXIS_TXT}>{d.label}</text>
        ))}
        {data.map((d, i) => (
          <rect key={i} x={x(i) - slot / 2} y={T - 8} width={slot} height={plotH + 8} fill="transparent"
            onMouseEnter={() => setHover(i)} onClick={() => setHover(i)} />
        ))}
      </svg>
      {hover !== null && (
        <Tip x={(x(hover) / W) * 100} y={(y(data[hover].value) / H) * 100}>
          <div className="mb-0.5 font-semibold">{data[hover].label}</div>
          <TipRow color={color} label={data[hover].tipLabel} value={data[hover].tipValue} />
        </Tip>
      )}
    </div>
  )
}

// ---------- rosca (donut) com legenda ----------
export interface DonutDatum { label: string; value: number; color: string; sub?: string }
export function Donut({
  data, format, centerLabel, onSelect,
}: {
  data: DonutDatum[]; format: (v: number) => string; centerLabel: string
  onSelect?: (label: string) => void
}) {
  const [hover, setHover] = useState<number | null>(null)
  const total = data.reduce((s, d) => s + d.value, 0)
  const S = 210, C = S / 2, R_OUT = 96, R_IN = 62
  const polar = (r: number, deg: number) => {
    const rad = ((deg - 90) * Math.PI) / 180
    return [C + r * Math.cos(rad), C + r * Math.sin(rad)] as const
  }
  let acc = 0
  const segments = data.map((d) => {
    const frac = total > 0 ? d.value / total : 0
    const start = acc * 360
    acc += frac
    const end = acc * 360
    const gap = data.length > 1 ? 1 : 0
    const a0 = start + gap / 2, a1 = Math.max(a0, end - gap / 2)
    const large = a1 - a0 > 180 ? 1 : 0
    const [ox0, oy0] = polar(R_OUT, a0), [ox1, oy1] = polar(R_OUT, a1)
    const [ix1, iy1] = polar(R_IN, a1), [ix0, iy0] = polar(R_IN, a0)
    const path = frac >= 0.999
      ? `M${C},${C - R_OUT} A${R_OUT},${R_OUT} 0 1 1 ${C - 0.01},${C - R_OUT} L${C - 0.01},${C - R_IN} A${R_IN},${R_IN} 0 1 0 ${C},${C - R_IN} Z`
      : `M${ox0},${oy0} A${R_OUT},${R_OUT} 0 ${large} 1 ${ox1},${oy1} L${ix1},${iy1} A${R_IN},${R_IN} 0 ${large} 0 ${ix0},${iy0} Z`
    const [lx, ly] = polar((R_OUT + R_IN) / 2, (start + end) / 2)
    return { ...d, frac, path, lx, ly }
  })
  const active = hover !== null ? segments[hover] : null

  if (total <= 0) return <p className="py-8 text-center text-xs text-[var(--ec-muted)]">Sem dados para mostrar.</p>
  return (
    <div className="flex flex-col items-center gap-1 sm:flex-row sm:gap-3" onMouseLeave={() => setHover(null)}>
      <svg viewBox={`0 0 ${S} ${S}`} className="h-auto w-44 shrink-0 sm:w-48" role="img" aria-label="Gráfico de rosca">
        {segments.map((s, i) => (
          <g key={s.label} opacity={hover === null || hover === i ? 1 : 0.4}
            className={onSelect ? 'cursor-pointer' : undefined}
            onMouseEnter={() => setHover(i)}
            onClick={() => { setHover(i); onSelect?.(s.label) }}>
            <path d={s.path} fill={s.color}>
              <title>{`${s.label}: ${format(s.value)} (${fmtPct(s.frac * 100)})`}</title>
            </path>
            {s.frac >= 0.08 && (
              <text x={s.lx} y={s.ly + 3.5} textAnchor="middle" fontSize="11" fontWeight="600"
                fill="#fff" className="pointer-events-none">
                {fmtPct(s.frac * 100)}
              </text>
            )}
          </g>
        ))}
        <text x={C} y={C - 2} textAnchor="middle" fontSize="16" fontWeight="600" className="fill-[var(--ec-text)]">
          {active ? fmtPct(active.frac * 100) : format(total)}
        </text>
        <text x={C} y={C + 15} textAnchor="middle" fontSize="10.5" className={AXIS_TXT}>
          {active ? active.label : centerLabel}
        </text>
      </svg>
      <ul className="w-full min-w-0 flex-1">
        {segments.map((s, i) => (
          <li key={s.label}
            className={`flex items-center gap-2 px-1.5 py-1 text-xs ${hover === i ? 'bg-[var(--ec-surface2)]' : ''} ${onSelect ? 'cursor-pointer' : ''}`}
            onMouseEnter={() => setHover(i)}
            onClick={() => { setHover(i); onSelect?.(s.label) }}
            title={`${s.label}: ${format(s.value)} (${fmtPct(s.frac * 100)})`}>
            <span className="h-2.5 w-2.5 shrink-0" style={{ background: s.color }} />
            <span className="min-w-0 flex-1 truncate">
              {s.label}
              {s.sub && <span className="text-[var(--ec-muted)]"> · {s.sub}</span>}
            </span>
            <span className="shrink-0 font-semibold [font-variant-numeric:tabular-nums]">{format(s.value)}</span>
            <span className="w-11 shrink-0 text-right text-[var(--ec-muted)] [font-variant-numeric:tabular-nums]">
              {fmtPct(s.frac * 100)}
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
}

// ---------- gráfico de barras horizontais ----------
export interface RankedDatum { label: string; sub?: string; value: number; display: string; title?: string }
export function RankedBars({ data, colorful = false }: { data: RankedDatum[]; colorful?: boolean }) {
  const max = Math.max(1, ...data.map((d) => d.value))
  if (data.length === 0)
    return <p className="py-6 text-center text-xs text-[var(--ec-muted)]">Sem dados no período.</p>
  return (
    <div className="mt-1">
      {data.map((d, i) => {
        const color = colorful ? PBI_PALETTE[i % PBI_PALETTE.length] : PBI.blue
        return (
          <div key={`${d.label}-${i}`} className="py-[3px]" title={d.title || `${d.label}: ${d.display}`}>
            <div className="flex items-baseline justify-between gap-2 text-xs">
              <span className="min-w-0 flex-1 truncate">
                {d.label}
                {d.sub && <span className="text-[var(--ec-muted)]"> · {d.sub}</span>}
              </span>
              <span className="shrink-0 font-semibold [font-variant-numeric:tabular-nums]">{d.display}</span>
            </div>
            <div className="mt-0.5 h-[14px] bg-[var(--ec-surface2)]">
              <div className="h-full" style={{ width: `${Math.max(1, (d.value / max) * 100)}%`, background: color }} />
            </div>
          </div>
        )
      })}
    </div>
  )
}

// ---------- cartão de KPI (visual "Cartão" do Power BI) ----------
export function KpiCard({
  label, value, sub, delta, deltaLabel, goodWhenUp = true,
}: {
  label: string; value: string; sub: string
  delta?: number | null; deltaLabel?: string; goodWhenUp?: boolean
  spark?: number[]; color?: string
}) {
  const flat = delta !== undefined && delta !== null && Math.abs(delta) < 0.1
  const up = (delta ?? 0) >= 0
  const good = up === goodWhenUp
  return (
    <div className={CARD_CLS}>
      <p className="truncate text-xs text-[var(--ec-muted)]" title={label}>{label}</p>
      <p className="mt-0.5 truncate text-[26px] font-semibold leading-tight [font-variant-numeric:tabular-nums]"
        title={value}>{value}</p>
      <p className="truncate text-[11px] text-[var(--ec-muted)]" title={sub}>{sub}</p>
      {delta !== undefined && delta !== null && (
        <p className="mt-0.5 text-[11px]">
          <span className={flat ? 'text-[var(--ec-muted)]' : good ? 'font-semibold text-[#107C10]' : 'font-semibold text-[#C50F1F]'}>
            {flat ? '■' : up ? '▲' : '▼'} {fmtPct(delta)}
          </span>
          {deltaLabel && <span className="text-[var(--ec-muted)]"> {deltaLabel}</span>}
        </p>
      )}
    </div>
  )
}
