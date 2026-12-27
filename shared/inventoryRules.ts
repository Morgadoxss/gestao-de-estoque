import type { NotaFiscalEntrada, PurchaseOrder } from './types'

export function sanitizeCsvCell(value: unknown): string {
  const str = String(value ?? '')
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str
  if (/[;"\n\r]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`
  }
  return safe
}

export function buildCsvDocument(headers: string[], rows: unknown[][]): string {
  const lines = [
    headers.map(sanitizeCsvCell).join(';'),
    ...rows.map((row) => row.map(sanitizeCsvCell).join(';')),
  ]
  return `\ufeff${lines.join('\r\n')}\r\n`
}

export function parseExpectedAt(
  expectedAt: unknown,
  fallbackLeadDays: number,
  nowMs = Date.now(),
): { ok: true; iso: string } | { ok: false; error: string } {
  if (!expectedAt) {
    return {
      ok: true,
      iso: new Date(nowMs + fallbackLeadDays * 86400000).toISOString(),
    }
  }
  const parsed = new Date(String(expectedAt))
  if (isNaN(parsed.getTime())) {
    return { ok: false, error: 'Data prevista inválida.' }
  }
  return { ok: true, iso: parsed.toISOString() }
}

export function checkOrderReceiveConflict(
  order: PurchaseOrder,
  invoices: NotaFiscalEntrada[],
): string | null {
  const enteredInvoice = invoices.find(
    (inv) => inv.orderId === order.id && inv.status === 'entrada_lancada',
  )
  if (enteredInvoice) {
    return `Já existe nota fiscal lançada no estoque para o pedido PC-${order.number} (NF ${enteredInvoice.number}).`
  }
  return null
}

export function checkInvoiceEnterConflict(
  invoice: NotaFiscalEntrada,
  orders: PurchaseOrder[],
): string | null {
  if (!invoice.orderId) return null
  const linkedOrder = orders.find((o) => o.id === invoice.orderId)
  if (linkedOrder && linkedOrder.status === 'recebido') {
    return `Pedido PC-${linkedOrder.number} já foi recebido e lançado no estoque — entrada duplicada bloqueada.`
  }
  return null
}
