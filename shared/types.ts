export type Category = 'Materia-prima' | 'Embalagem' | 'Expedicao' | 'E-commerce' | 'Outros'
export type MovementType = 'entrada' | 'saida_entrega' | 'saida_ecommerce' | 'ajuste'
export type OrderStatus = 'pendente' | 'aprovado' | 'aguardando_entrega' | 'recebido' | 'cancelado'
export type InvoiceStatus = 'aguardando_entrada' | 'entrada_lancada'

export interface Item {
  id: string
  code: string
  name: string
  category: Category
  unit: string
  balance: number
  minStock: number
  avgCost: number
}

export interface Supplier {
  id: string
  name: string
  city: string
  contact: string
  leadDays: number
}

export interface Movement {
  id: string
  itemId: string
  type: MovementType
  qty: number // entrada/saidas: positivo; ajuste: com sinal
  reason: string
  ref?: string
  createdAt: string
}

export interface PurchaseOrder {
  id: string
  number: number
  supplierId: string
  itemId: string
  qty: number
  unitPrice: number
  total: number
  status: OrderStatus
  createdAt: string
  expectedAt: string
  receivedAt: string | null
}

// Nota fiscal de ENTRADA (mercadoria que chegou de fornecedor).
// O levantamento do setor é só de entrada — não há NF de saída aqui.
export interface InvoiceItem {
  itemId: string
  qty: number
  unitPrice: number
  total: number
}

export interface NotaFiscalEntrada {
  id: string
  number: string // número da NF (fictício no seed)
  supplierId: string
  arrivedAt: string // quando a NF/mercadoria chegou
  items: InvoiceItem[]
  total: number
  status: InvoiceStatus
  orderId: string | null // pedido de compra vinculado, quando houver
  enteredAt: string | null // quando a entrada foi lançada no estoque
}

export interface StoreData {
  items: Item[]
  suppliers: Supplier[]
  movements: Movement[]
  orders: PurchaseOrder[]
  invoices: NotaFiscalEntrada[]
  nextOrderNumber: number
  nextMovementId: number
  nextInvoiceSeq: number
}
