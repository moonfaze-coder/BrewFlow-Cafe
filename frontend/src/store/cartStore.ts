import { create } from 'zustand'
import type { Modifier, Product } from '../api/types'

export interface CartItem {
  key: string
  product: Product
  modifiers: Modifier[]
  quantity: number
  unitPrice: number
}

interface CartState {
  items: CartItem[]
  isDrawerOpen: boolean
  activeOrderId: string | null
  openDrawer: () => void
  closeDrawer: () => void
  setActiveOrderId: (id: string | null) => void
  addItem: (product: Product, modifiers: Modifier[], quantity?: number) => void
  updateQuantity: (key: string, delta: number) => void
  removeItem: (key: string) => void
  clearCart: () => void
  totalCount: () => number
  subtotal: () => number
}

function makeCartKey(productId: number, modifiers: Modifier[]): string {
  const modIds = modifiers
    .map((m) => m.id)
    .sort((a, b) => a - b)
    .join(',')
  return `${productId}:${modIds}`
}

function calcUnitPrice(product: Product, modifiers: Modifier[]): number {
  const base = Number(product.base_price)
  const delta = modifiers.reduce((sum, m) => sum + Number(m.price_delta), 0)
  return Math.round((base + delta) * 100) / 100
}

export const useCartStore = create<CartState>((set, get) => ({
  items: [],
  isDrawerOpen: false,
  activeOrderId: localStorage.getItem('brewflow_active_order_id'),

  openDrawer: () => set({ isDrawerOpen: true }),
  closeDrawer: () => set({ isDrawerOpen: false }),
  setActiveOrderId: (id) => {
    if (id) {
      localStorage.setItem('brewflow_active_order_id', id)
    } else {
      localStorage.removeItem('brewflow_active_order_id')
    }
    set({ activeOrderId: id })
  },

  addItem: (product, modifiers, quantity = 1) => {
    const key = makeCartKey(product.id, modifiers)
    const unitPrice = calcUnitPrice(product, modifiers)
    set((state) => {
      const existing = state.items.find((i) => i.key === key)
      if (existing) {
        return {
          items: state.items.map((i) =>
            i.key === key ? { ...i, quantity: i.quantity + quantity } : i,
          ),
        }
      }
      return {
        items: [...state.items, { key, product, modifiers, quantity, unitPrice }],
      }
    })
  },

  updateQuantity: (key, delta) =>
    set((state) => ({
      items: state.items
        .map((i) => (i.key === key ? { ...i, quantity: i.quantity + delta } : i))
        .filter((i) => i.quantity > 0),
    })),

  removeItem: (key) =>
    set((state) => ({
      items: state.items.filter((i) => i.key !== key),
    })),

  clearCart: () => set({ items: [] }),

  totalCount: () => get().items.reduce((sum, i) => sum + i.quantity, 0),
  subtotal: () => get().items.reduce((sum, i) => sum + i.unitPrice * i.quantity, 0),
}))
