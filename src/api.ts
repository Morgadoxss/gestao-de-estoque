import { localApi } from './localApi'

let useLocalOnly =
  typeof window !== 'undefined' &&
  (window.location.hostname.endsWith('.github.io') || window.location.hostname === 'github.io')

async function req<T>(
  url: string,
  fallback: () => Promise<T>,
  options?: RequestInit,
): Promise<T> {
  if (useLocalOnly) return fallback()
  let r: Response
  try {
    r = await fetch(url, { headers: { 'Content-Type': 'application/json' }, ...options })
  } catch {
    useLocalOnly = true
    return fallback()
  }
  const contentType = r.headers.get('content-type') || ''
  if (!contentType.includes('application/json')) {
    useLocalOnly = true
    return fallback()
  }
  const data = await r.json().catch(() => null)
  if (!r.ok) {
    if (r.status === 404 && !data) {
      useLocalOnly = true
      return fallback()
    }
    throw new Error((data as any)?.error || 'Erro ao falar com o servidor.')
  }
  return data as T
}

export const api = {
  dashboard: () => req<any>('/api/dashboard', () => localApi.dashboard()),
  items: (params = '') => req<any>(`/api/items${params}`, () => localApi.items(params)),
  movements: (params = '') => req<any>(`/api/movements${params}`, () => localApi.movements(params)),
  orders: (params = '') => req<any>(`/api/orders${params}`, () => localApi.orders(params)),
  meta: () => req<any>('/api/meta', () => localApi.meta()),
  createMovement: (body: any) =>
    req<any>('/api/movements', () => localApi.createMovement(body), {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  createOrder: (body: any) =>
    req<any>('/api/orders', () => localApi.createOrder(body), {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  setOrderStatus: (id: string, status: string) =>
    req<any>(`/api/orders/${id}/status`, () => localApi.setOrderStatus(id, status), {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }),
  invoices: (params = '') => req<any>(`/api/invoices${params}`, () => localApi.invoices(params)),
  createInvoice: (body: any) =>
    req<any>('/api/invoices', () => localApi.createInvoice(body), {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  enterInvoice: (id: string) =>
    req<any>(`/api/invoices/${id}/enter`, () => localApi.enterInvoice(id), {
      method: 'POST',
      body: '{}',
    }),
}
