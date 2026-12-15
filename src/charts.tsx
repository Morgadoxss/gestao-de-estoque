// Componentes de gráfico próprios em SVG/CSS, estilo Power BI:
// cards brancos com sombra suave, paleta categórica viva, grade/eixos,
// legenda, tooltip com valor exato e responsivo via viewBox (sem lib).
import { ReactNode, useEffect, useId, useState } from 'react'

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
  'rounded-2xl border border-[var(--ec-border)] bg-[var(--ec-surface)] p-4 ' +
  'shadow-[0_1px_2px_rgba(16,24,40,0.06),0_10px_28px_-14px_rgba(16,24,40,0.22)] ec-rise'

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
const GRID = 'stroke-[var(--ec-border)]'

function Tip({ x, y, children }: { x: number; y: number; children: ReactNode }) {
  return (
    <div
      className="pointer-events-none absolute z-10 -translate-x-1/2 whitespace-nowrap rounded-lg bg-slate-900/95 px-2.5 py-1.5 text-xs font-semibold text-white shadow-xl dark:bg-slate-100 dark:text-slate-900"
      style={{
        left: `${Math.min(86, Math.max(14, x))}%`,
        top: `${y}%`,
        transform: 'translate(-50%, calc(-100% - 10px))',
      }}
    >
      {children}
    </div>
  )
}

function TipRow({ color, label, value }: { color: string; label: string; value: string }) {
  return (
    <div className="flex items-center gap-1.5">
      <span className="h-2 w-2 shrink-0 rounded-[3px]" style={{ background: color }} />
      <span className="opacity-75">{label}</span>
      <span className="ml-auto pl-3 font-extrabold">{value}</span>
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
      <div className="mb-1 flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
        <div>
          <h2 className="font-extrabold leading-snug">{title}</h2>
          {subtitle && <p className="text-xs text-[var(--ec-muted)]">{subtitle}</p>}
        </div>
        {legend}
      </div>
      {children}
    </section>
  )
}

export function Legend({ items }: { items: { label: string; color: string; line?: boolean }[] }) {
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-semibold text-[var(--ec-muted)]">
      {items.map((i) => (
        <span key={i.label} className="flex items-center gap-1.5">
          {i.line ? (
            <span className="relative h-[3px] w-4 rounded-full" style={{ background: i.color }}>
              <span
                className="absolute left-1/2 top-1/2 h-[7px] w-[7px] -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-[var(--ec-surface)]"
                style={{ background: i.color }}
              />
            </span>
          ) : (
            <span className="h-2.5 w-2.5 rounded-[3px]" style={{ background: i.color }} />
          )}
          {i.label}
        </span>
      ))}
    </div>
  )
}

const barTopPath = (x: number, y: number, w: number, h: number, r = 4) => {
  const rr = Math.max(0, Math.min(r, w / 2, h))
  return `M${x},${y + h} L${x},${y + rr} Q${x},${y} ${x + rr},${y} L${x + w - rr},${y} Q${x + w},${y} ${x + w},${y + rr} L${x + w},${y + h} Z`
}

// ---------- colunas agrupadas + linha (entradas x saídas + líquido) ----------
export interface GroupedDatum { label: string; a: number; b: number }
export function GroupedColumnsLine({
  data, aName, bName, lineName, aColor, bColor, lineColor, format, formatAxis,
}: {
  data: GroupedDatum[]
  aName: string; bName: string; lineName: string
  aColor: string; bColor: string; lineColor: string
  format: (v: number) => string
  formatAxis: (v: number) => string
}) {
  const [hover, setHover] = useState<number | null>(null)
  const W = 640, H = 300, L = 66, R = 14, T = 16, B = 32
  const plotW = W - L - R, plotH = H - T - B
  const line = data.map((d) => d.a - d.b)
  const { lo, hi, ticks } = niceScale(
    Math.min(0, ...line),
    Math.max(1, ...data.flatMap((d) => [d.a, d.b]), ...line),
  )
  const y = (v: number) => T + plotH - ((v - lo) / (hi - lo)) * plotH
  const slot = plotW / Math.max(1, data.length)
  const barW = Math.min(16, slot * 0.3)
  const cx = (i: number) => L + slot * i + slot / 2
  const linePts = line.map((v, i) => `${cx(i)},${y(v)}`).join(' ')

  return (
    <div className="relative" onMouseLeave={() => setHover(null)}>
      <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img"
        aria-label={`${aName} x ${bName} com linha de ${lineName}`}>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={L} x2={W - R} y1={y(t)} y2={y(t)}
              className={t === 0 ? 'stroke-[var(--ec-muted)]' : GRID}
              strokeWidth={t === 0 ? 1.2 : 1} strokeDasharray={t === 0 ? '' : '3 4'} opacity={t === 0 ? 0.6 : 0.8} />
            <text x={L - 8} y={y(t) + 4} textAnchor="end" fontSize="12" className={AXIS_TXT}>
              {formatAxis(t)}
            </text>
          </g>
        ))}
        {hover !== null && (
          <rect x={L + slot * hover + 1} y={T - 6} width={slot - 2} height={plotH + 6}
            rx="6" className="fill-[var(--ec-surface2)]" opacity="0.65" />
        )}
        {data.map((d, i) => (
          <g key={i} opacity={hover === null || hover === i ? 1 : 0.45} className="transition-opacity duration-150">
            <path d={barTopPath(cx(i) - barW - 1.5, y(Math.max(0, d.a)), barW, Math.max(0, y(0) - y(Math.max(0, d.a))))}
              fill={aColor}><title>{`${d.label} — ${aName}: ${format(d.a)}`}</title></path>
            <path d={barTopPath(cx(i) + 1.5, y(Math.max(0, d.b)), barW, Math.max(0, y(0) - y(Math.max(0, d.b))))}
              fill={bColor}><title>{`${d.label} — ${bName}: ${format(d.b)}`}</title></path>
          </g>
        ))}
        <polyline points={linePts} fill="none" stroke={lineColor} strokeWidth="2.5"
          strokeLinejoin="round" strokeLinecap="round" />
        {line.map((v, i) => (
          <circle key={i} cx={cx(i)} cy={y(v)} r={hover === i ? 5 : 3.5} fill={lineColor}
            className="stroke-[var(--ec-surface)] transition-all duration-150" strokeWidth="1.8">
            <title>{`${data[i].label} — ${lineName}: ${format(v)}`}</title>
          </circle>
        ))}
        {data.map((d, i) => (
          <text key={i} x={cx(i)} y={H - 10} textAnchor="middle" fontSize="12"
            className={hover === i ? 'fill-[var(--ec-text)] font-bold' : AXIS_TXT}>
            {d.label}
          </text>
        ))}
        {data.map((d, i) => (
          <rect key={i} x={L + slot * i} y={T - 6} width={slot} height={plotH + 6} fill="transparent"
            onMouseEnter={() => setHover(i)} onClick={() => setHover(i)} />
        ))}
      </svg>
      {hover !== null && (
        <Tip x={(cx(hover) / W) * 100}
          y={(Math.min(y(data[hover].a), y(data[hover].b), y(line[hover])) / H) * 100}>
          <div className="mb-0.5 font-extrabold">{data[hover].label}</div>
          <TipRow color={aColor} label={aName} value={format(data[hover].a)} />
          <TipRow color={bColor} label={bName} value={format(data[hover].b)} />
          <TipRow color={lineColor} label={lineName} value={format(line[hover])} />
        </Tip>
      )}
    </div>
  )
}

// ---------- colunas empilhadas (NFs por semana) ----------
export interface StackedDatum { label: string; bottom: number; top: number; tip: { color: string; label: string; value: string }[] }
export function StackedColumns({
  data, bottomColor, topColor, formatAxis,
}: {
  data: StackedDatum[]; bottomColor: string; topColor: string; formatAxis: (v: number) => string
}) {
  const [hover, setHover] = useState<number | null>(null)
  const W = 640, H = 300, L = 44, R = 14, T = 24, B = 32
  const plotW = W - L - R, plotH = H - T - B
  const { hi, ticks } = niceScale(0, Math.max(1, ...data.map((d) => d.bottom + d.top)))
  const y = (v: number) => T + plotH - (v / hi) * plotH
  const slot = plotW / Math.max(1, data.length)
  const barW = Math.min(38, slot * 0.52)
  const cx = (i: number) => L + slot * i + slot / 2

  return (
    <div className="relative" onMouseLeave={() => setHover(null)}>
      <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label="Gráfico de colunas empilhadas">
        {ticks.map((t) => (
          <g key={t}>
            <line x1={L} x2={W - R} y1={y(t)} y2={y(t)} className={GRID}
              strokeWidth="1" strokeDasharray={t === 0 ? '' : '3 4'} />
            <text x={L - 8} y={y(t) + 4} textAnchor="end" fontSize="12" className={AXIS_TXT}>
              {formatAxis(t)}
            </text>
          </g>
        ))}
        {hover !== null && (
          <rect x={L + slot * hover + 1} y={T - 14} width={slot - 2} height={plotH + 14}
            rx="6" className="fill-[var(--ec-surface2)]" opacity="0.65" />
        )}
        {data.map((d, i) => {
          const total = d.bottom + d.top
          const x = cx(i) - barW / 2
          return (
            <g key={i} opacity={hover === null || hover === i ? 1 : 0.45} className="transition-opacity duration-150">
              {d.top > 0 && (
                <path d={barTopPath(x, y(total), barW, Math.max(0, y(d.bottom) - y(total)))} fill={topColor} />
              )}
              {d.bottom > 0 && (
                d.top > 0
                  ? <rect x={x} y={y(d.bottom)} width={barW} height={Math.max(0, y(0) - y(d.bottom))} fill={bottomColor} />
                  : <path d={barTopPath(x, y(d.bottom), barW, Math.max(0, y(0) - y(d.bottom)))} fill={bottomColor} />
              )}
              {total > 0 && (
                <text x={cx(i)} y={y(total) - 7} textAnchor="middle" fontSize="13" fontWeight="800"
                  className="fill-[var(--ec-text)]">{total}</text>
              )}
              <text x={cx(i)} y={H - 10} textAnchor="middle" fontSize="12"
                className={hover === i ? 'fill-[var(--ec-text)] font-bold' : AXIS_TXT}>{d.label}</text>
            </g>
          )
        })}
        {data.map((d, i) => (
          <rect key={i} x={L + slot * i} y={T - 14} width={slot} height={plotH + 14} fill="transparent"
            onMouseEnter={() => setHover(i)} onClick={() => setHover(i)} />
        ))}
      </svg>
      {hover !== null && (
        <Tip x={(cx(hover) / W) * 100} y={(y(data[hover].bottom + data[hover].top) / H) * 100}>
          <div className="mb-0.5 font-extrabold">{data[hover].label}</div>
          {data[hover].tip.map((r) => <TipRow key={r.label} {...r} />)}
        </Tip>
      )}
    </div>
  )
}

// ---------- linha/área com gradiente e pontos ----------
export interface AreaDatum { label: string; value: number; tipLabel: string; tipValue: string }
export function AreaLine({
  data, color, formatAxis,
}: {
  data: AreaDatum[]; color: string; formatAxis: (v: number) => string
}) {
  const [hover, setHover] = useState<number | null>(null)
  const gid = useId().replace(/[^a-zA-Z0-9]/g, '')
  const W = 640, H = 260, L = 66, R = 14, T = 18, B = 32
  const plotW = W - L - R, plotH = H - T - B
  const { hi, ticks } = niceScale(0, Math.max(1, ...data.map((d) => d.value)))
  const y = (v: number) => T + plotH - (v / hi) * plotH
  const x = (i: number) => L + (data.length <= 1 ? plotW / 2 : (i / (data.length - 1)) * plotW)
  const pts = data.map((d, i) => [x(i), y(d.value)] as const)
  // curva suave (Catmull-Rom -> Bézier)
  const smooth = pts.map((p, i) => {
    if (i === 0) return `M${p[0]},${p[1]}`
    const p0 = pts[Math.max(0, i - 2)], p1 = pts[i - 1], p2 = p, p3 = pts[Math.min(pts.length - 1, i + 1)]
    const c1x = p1[0] + (p2[0] - p0[0]) / 6, c1y = p1[1] + (p2[1] - p0[1]) / 6
    const c2x = p2[0] - (p3[0] - p1[0]) / 6, c2y = p2[1] - (p3[1] - p1[1]) / 6
    return `C${c1x},${c1y} ${c2x},${c2y} ${p2[0]},${p2[1]}`
  }).join(' ')
  const slot = plotW / Math.max(1, data.length)

  return (
    <div className="relative" onMouseLeave={() => setHover(null)}>
      <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label="Gráfico de linha com área">
        <defs>
          <linearGradient id={`ag${gid}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={color} stopOpacity="0.38" />
            <stop offset="100%" stopColor={color} stopOpacity="0.02" />
          </linearGradient>
        </defs>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={L} x2={W - R} y1={y(t)} y2={y(t)} className={GRID}
              strokeWidth="1" strokeDasharray={t === 0 ? '' : '3 4'} />
            <text x={L - 8} y={y(t) + 4} textAnchor="end" fontSize="12" className={AXIS_TXT}>
              {formatAxis(t)}
            </text>
          </g>
        ))}
        <path d={`${smooth} L${x(data.length - 1)},${y(0)} L${x(0)},${y(0)} Z`} fill={`url(#ag${gid})`} />
        <path d={smooth} fill="none" stroke={color} strokeWidth="2.5" strokeLinecap="round" />
        {hover !== null && (
          <line x1={x(hover)} x2={x(hover)} y1={T} y2={y(0)} className={GRID} strokeWidth="1.2" strokeDasharray="3 3" />
        )}
        {pts.map((p, i) => (
          <circle key={i} cx={p[0]} cy={p[1]} r={hover === i ? 5.5 : 3.5} fill={color}
            className="stroke-[var(--ec-surface)] transition-all duration-150" strokeWidth="1.8">
            <title>{`${data[i].label} — ${data[i].tipLabel}: ${data[i].tipValue}`}</title>
          </circle>
        ))}
        {data.map((d, i) => (
          <text key={i} x={x(i)} y={H - 10} textAnchor="middle" fontSize="12"
            className={hover === i ? 'fill-[var(--ec-text)] font-bold' : AXIS_TXT}>{d.label}</text>
        ))}
        {data.map((d, i) => (
          <rect key={i} x={x(i) - slot / 2} y={T - 8} width={slot} height={plotH + 8} fill="transparent"
            onMouseEnter={() => setHover(i)} onClick={() => setHover(i)} />
        ))}
      </svg>
      {hover !== null && (
        <Tip x={(x(hover) / W) * 100} y={(y(data[hover].value) / H) * 100}>
          <div className="mb-0.5 font-extrabold">{data[hover].label}</div>
          <TipRow color={color} label={data[hover].tipLabel} value={data[hover].tipValue} />
        </Tip>
      )}
    </div>
  )
}

// ---------- rosca (donut) com legenda e percentuais ----------
export interface DonutDatum { label: string; value: number; color: string; sub?: string }
export function Donut({
  data, format, centerLabel,
}: {
  data: DonutDatum[]; format: (v: number) => string; centerLabel: string
}) {
  const [hover, setHover] = useState<number | null>(null)
  const total = data.reduce((s, d) => s + d.value, 0)
  const S = 230, C = S / 2, R_OUT = 104, R_IN = 70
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
    const gap = data.length > 1 ? 1.4 : 0
    const a0 = start + gap / 2, a1 = Math.max(a0, end - gap / 2)
    const large = a1 - a0 > 180 ? 1 : 0
    const [ox0, oy0] = polar(R_OUT, a0), [ox1, oy1] = polar(R_OUT, a1)
    const [ix1, iy1] = polar(R_IN, a1), [ix0, iy0] = polar(R_IN, a0)
    const path = frac >= 0.999
      ? `M${C},${C - R_OUT} A${R_OUT},${R_OUT} 0 1 1 ${C - 0.01},${C - R_OUT} L${C - 0.01},${C - R_IN} A${R_IN},${R_IN} 0 1 0 ${C},${C - R_IN} Z`
      : `M${ox0},${oy0} A${R_OUT},${R_OUT} 0 ${large} 1 ${ox1},${oy1} L${ix1},${iy1} A${R_IN},${R_IN} 0 ${large} 0 ${ix0},${iy0} Z`
    const mid = (start + end) / 2
    const [lx, ly] = polar((R_OUT + R_IN) / 2, mid)
    const [dx, dy] = polar(6, mid)
    return { ...d, frac, path, lx, ly, dx: dx - C, dy: dy - C }
  })
  const active = hover !== null ? segments[hover] : null

  if (total <= 0) return <p className="py-8 text-center text-sm text-[var(--ec-muted)]">Sem dados para mostrar.</p>
  return (
    <div className="flex flex-col items-center gap-2 sm:flex-row sm:gap-4" onMouseLeave={() => setHover(null)}>
      <svg viewBox={`0 0 ${S} ${S}`} className="h-auto w-52 shrink-0 sm:w-56" role="img" aria-label="Gráfico de rosca">
        {segments.map((s, i) => (
          <g key={s.label} className="transition-all duration-200"
            style={{ transform: hover === i ? `translate(${s.dx}px, ${s.dy}px)` : undefined }}
            opacity={hover === null || hover === i ? 1 : 0.4}
            onMouseEnter={() => setHover(i)} onClick={() => setHover(i)}>
            <path d={s.path} fill={s.color}>
              <title>{`${s.label}: ${format(s.value)} (${fmtPct(s.frac * 100)})`}</title>
            </path>
            {s.frac >= 0.07 && (
              <text x={s.lx} y={s.ly + 4} textAnchor="middle" fontSize="12.5" fontWeight="800"
                fill="#fff" className="pointer-events-none">
                {fmtPct(s.frac * 100)}
              </text>
            )}
          </g>
        ))}
        <text x={C} y={C - 4} textAnchor="middle" fontSize="19" fontWeight="800" className="fill-[var(--ec-text)]">
          {active ? fmtPct(active.frac * 100) : format(total)}
        </text>
        <text x={C} y={C + 16} textAnchor="middle" fontSize="11.5" className={AXIS_TXT}>
          {active ? active.label : centerLabel}
        </text>
      </svg>
      <ul className="w-full min-w-0 flex-1 space-y-0.5">
        {segments.map((s, i) => (
          <li key={s.label}
            className={`flex cursor-default items-center gap-2 rounded-lg px-2 py-1.5 text-sm transition-colors ${hover === i ? 'bg-[var(--ec-surface2)]' : ''}`}
            onMouseEnter={() => setHover(i)} onClick={() => setHover(i)}
            title={`${s.label}: ${format(s.value)} (${fmtPct(s.frac * 100)})`}>
            <span className="h-3 w-3 shrink-0 rounded-[4px]" style={{ background: s.color }} />
            <span className="min-w-0 flex-1 truncate font-semibold">
              {s.label}
              {s.sub && <span className="block truncate text-xs font-normal text-[var(--ec-muted)]">{s.sub}</span>}
            </span>
            <span className="shrink-0 text-right">
              <span className="block font-extrabold [font-variant-numeric:tabular-nums]">{format(s.value)}</span>
              <span className="block text-xs text-[var(--ec-muted)]">{fmtPct(s.frac * 100)}</span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
}

// ---------- barras horizontais ranqueadas ----------
export interface RankedDatum { label: string; sub?: string; value: number; display: string; title?: string }
export function RankedBars({ data, colorful = false }: { data: RankedDatum[]; colorful?: boolean }) {
  const [on, setOn] = useState(false)
  useEffect(() => {
    const id = requestAnimationFrame(() => setOn(true))
    return () => cancelAnimationFrame(id)
  }, [])
  const max = Math.max(1, ...data.map((d) => d.value))
  if (data.length === 0)
    return <p className="py-6 text-center text-sm text-[var(--ec-muted)]">Sem dados no período.</p>
  return (
    <ol className="mt-2 space-y-3">
      {data.map((d, i) => {
        const color = colorful ? PBI_PALETTE[i % PBI_PALETTE.length] : PBI.blue
        return (
          <li key={`${d.label}-${i}`} title={d.title || `${d.label}: ${d.display}`}>
            <div className="flex items-baseline gap-2 text-sm">
              <span className="flex h-5 w-5 shrink-0 translate-y-0.5 items-center justify-center rounded-full text-[11px] font-extrabold text-white"
                style={{ background: color }}>{i + 1}</span>
              <span className="min-w-0 flex-1 truncate font-semibold">{d.label}</span>
              <span className="shrink-0 font-extrabold [font-variant-numeric:tabular-nums]">{d.display}</span>
            </div>
            {d.sub && <p className="ml-7 text-xs text-[var(--ec-muted)]">{d.sub}</p>}
            <div className="ml-7 mt-1 h-3 overflow-hidden rounded-full bg-[var(--ec-surface2)]">
              <div className="h-full rounded-full transition-[width] duration-700 ease-out"
                style={{
                  width: on ? `${Math.max(2, (d.value / max) * 100)}%` : '0%',
                  background: `linear-gradient(90deg, ${color}99, ${color})`,
                  transitionDelay: `${i * 60}ms`,
                }} />
            </div>
          </li>
        )
      })}
    </ol>
  )
}

// ---------- sparkline + KPI card ----------
export function Sparkline({ values, color }: { values: number[]; color: string }) {
  const gid = useId().replace(/[^a-zA-Z0-9]/g, '')
  if (values.length < 2) return null
  const W = 140, H = 38, P = 3
  const min = Math.min(...values), max = Math.max(...values)
  const span = max - min || 1
  const x = (i: number) => P + (i / (values.length - 1)) * (W - P * 2)
  const y = (v: number) => H - P - ((v - min) / span) * (H - P * 2)
  const pts = values.map((v, i) => `${x(i)},${y(v)}`).join(' ')
  return (
    <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="h-9 w-full" aria-hidden="true">
      <defs>
        <linearGradient id={`sg${gid}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.35" />
          <stop offset="100%" stopColor={color} stopOpacity="0.02" />
        </linearGradient>
      </defs>
      <polygon points={`${P},${H - P} ${pts} ${W - P},${H - P}`} fill={`url(#sg${gid})`} />
      <polyline points={pts} fill="none" stroke={color} strokeWidth="2" strokeLinejoin="round"
        strokeLinecap="round" vectorEffect="non-scaling-stroke" />
    </svg>
  )
}

export function KpiCard({
  label, value, sub, delta, deltaLabel, goodWhenUp = true, spark, color,
}: {
  label: string; value: string; sub: string
  delta?: number | null; deltaLabel?: string; goodWhenUp?: boolean
  spark?: number[]; color: string
}) {
  const flat = delta !== undefined && delta !== null && Math.abs(delta) < 0.1
  const up = (delta ?? 0) >= 0
  const good = up === goodWhenUp
  return (
    <div className={`${CARD_CLS} relative overflow-hidden !p-0`}>
      <div className="h-1" style={{ background: `linear-gradient(90deg, ${color}, ${color}33)` }} />
      <div className="p-4 pb-3">
        <div className="flex items-start justify-between gap-2">
          <p className="text-xs font-bold uppercase tracking-wide text-[var(--ec-muted)]">{label}</p>
          {delta !== undefined && delta !== null && (
            <span title={deltaLabel}
              className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-extrabold ${
                flat
                  ? 'bg-slate-100 text-slate-600 dark:bg-slate-500/15 dark:text-slate-400'
                  : good
                    ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-400'
                    : 'bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-400'
              }`}>
              {flat ? '■' : up ? '▲' : '▼'} {fmtPct(delta)}
            </span>
          )}
        </div>
        <p className="mt-1 truncate text-[22px] font-extrabold leading-tight [font-variant-numeric:tabular-nums] sm:text-2xl"
          title={value}>{value}</p>
        <p className="truncate text-xs text-[var(--ec-muted)]" title={sub}>{sub}</p>
        {deltaLabel && <p className="mt-0.5 truncate text-[11px] text-[var(--ec-muted)]">{deltaLabel}</p>}
      </div>
      {spark && spark.length > 1 && (
        <div className="px-2 pb-1"><Sparkline values={spark} color={color} /></div>
      )}
    </div>
  )
}
