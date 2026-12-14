export type UserRole = 'customer' | 'barista' | 'admin'
export type DeliveryType = 'pickup' | 'delivery'
export type OrderStatus =
  | 'pending'
  | 'accepted'
  | 'preparing'
  | 'ready'
  | 'completed'
  | 'canceled'
export type BookingStatus = 'pending' | 'confirmed' | 'canceled'

export interface User {
  id: number
  phone: string
  email: string | null
  name: string
  role: UserRole
  bonus_balance: number
  created_at: string
}

export interface BonusTransaction {
  id: number
  order_id: string | null
  amount: number
  reason: 'order_cashback' | 'order_payment' | 'welcome_bonus'
  created_at: string
}

export interface UserProfile extends User {
  bonus_transactions: BonusTransaction[]
}

export interface TokenResponse {
  access_token: string
  refresh_token: string
  token_type: string
  user: User
}

export interface Modifier {
  id: number
  product_id: number
  group_name: string
  name: string
  price_delta: string
  is_required: boolean
}

export interface Product {
  id: number
  category_id: number
  name: string
  description: string
  base_price: string
  weight_grams: number
  calories: number
  image_url: string
  is_available: boolean
  modifiers: Modifier[]
}

export interface Category {
  id: number
  name: string
  slug: string
  sort_order: number
  is_active: boolean
}

export interface CategoryWithProducts extends Category {
  products: Product[]
}

export interface SelectedModifierSnapshot {
  id: number
  group_name: string
  name: string
  price_delta: string
}

export interface OrderItem {
  id: number
  product_id: number
  product_name_snapshot: string
  quantity: number
  unit_price: string
  selected_modifiers: SelectedModifierSnapshot[]
}

export interface Order {
  id: string
  order_number: string
  user_id: number
  delivery_type: DeliveryType
  delivery_address: string | null
  pickup_time: string | null
  status: OrderStatus
  subtotal: string
  discount_amount: string
  bonus_spent: string
  total_amount: string
  comment: string | null
  created_at: string
  items: OrderItem[]
  customer_name?: string | null
  customer_phone?: string | null
}

export interface PaginatedOrders {
  items: Order[]
  total: number
  page: number
  page_size: number
}

export interface OrderCalculation {
  items: {
    product_id: number
    product_name: string
    quantity: number
    unit_price: string
    line_total: string
    selected_modifiers: SelectedModifierSnapshot[]
  }[]
  subtotal: string
  discount_amount: string
  promo_code_applied: string | null
  max_bonus_allowed: number
  bonus_spent: string
  total_amount: string
  estimated_cashback: number
}

export interface Booking {
  id: number
  user_id: number | null
  guest_name: string
  guest_phone: string
  guests_count: number
  booking_datetime: string
  status: BookingStatus
  comment: string | null
  created_at: string
}

export interface PromoCode {
  id: number
  code: string
  discount_percent: number
  min_order_amount: string
  max_uses: number
  used_count: number
  expires_at: string | null
  is_active: boolean
}

export interface DashboardData {
  period: string
  revenue: string
  orders_count: number
  average_check: string
  top_products: {
    product_id: number
    product_name: string
    quantity_sold: number
    revenue: string
  }[]
  daily_sales: {
    date: string
    revenue: string
    orders_count: number
  }[]
}

export type SiteSettings = Record<string, string>
