export type Category = 'Materia-prima' | 'Embalagem' | 'Expedicao' | 'E-commerce' | 'Outros'
export type MovementType = 'entrada' | 'saida_entrega' | 'saida_ecommerce' | 'ajuste'
export type OrderStatus = 'pendente' | 'aprovado' | 'aguardando_entrega' | 'recebido' | 'cancelado'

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

export interface StoreData {
  items: Item[]
  suppliers: Supplier[]
  movements: Movement[]
  orders: PurchaseOrder[]
  nextOrderNumber: number
  nextMovementId: number
}
