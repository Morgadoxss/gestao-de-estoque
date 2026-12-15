async function req<T>(url: string, options?: RequestInit): Promise<T> {
  const r = await fetch(url, { headers: { 'Content-Type': 'application/json' }, ...options })
  const data = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error((data as any).error || 'Erro ao falar com o servidor.')
  return data as T
}
export const api = {
  dashboard: () => req<any>('/api/dashboard'),
  items: (params = '') => req<any>(`/api/items${params}`),
  movements: (params = '') => req<any>(`/api/movements${params}`),
  orders: (params = '') => req<any>(`/api/orders${params}`),
  meta: () => req<any>('/api/meta'),
  createMovement: (body: any) => req<any>('/api/movements', { method: 'POST', body: JSON.stringify(body) }),
  createOrder: (body: any) => req<any>('/api/orders', { method: 'POST', body: JSON.stringify(body) }),
  setOrderStatus: (id: string, status: string) =>
    req<any>(`/api/orders/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status }) }),
  invoices: (params = '') => req<any>(`/api/invoices${params}`),
  createInvoice: (body: any) => req<any>('/api/invoices', { method: 'POST', body: JSON.stringify(body) }),
  enterInvoice: (id: string) => req<any>(`/api/invoices/${id}/enter`, { method: 'POST', body: '{}' }),
}
