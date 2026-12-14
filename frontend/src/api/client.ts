import axios from 'axios'
import type {
  Booking,
  BookingStatus,
  Category,
  CategoryWithProducts,
  DashboardData,
  DeliveryType,
  Order,
  OrderCalculation,
  OrderStatus,
  PaginatedOrders,
  Product,
  PromoCode,
  SiteSettings,
  TokenResponse,
  UserProfile,
} from './types'

export const api = axios.create({
  baseURL: '/api/v1',
  headers: { 'Content-Type': 'application/json' },
})

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('brewflow_access_token')
  if (token) {
    config.headers.Authorization = `Bearer ${token}`
  }
  return config
})

// Auth
export const authApi = {
  register: (payload: { phone: string; password: string; name: string; email?: string }) =>
    api.post<TokenResponse>('/auth/register', payload).then((r) => r.data),
  login: (payload: { phone: string; password: string }) =>
    api.post<TokenResponse>('/auth/login', payload).then((r) => r.data),
  me: () => api.get<UserProfile>('/auth/me').then((r) => r.data),
}

// Public menu & settings
export const menuApi = {
  getMenu: () => api.get<CategoryWithProducts[]>('/menu').then((r) => r.data),
  getSettings: () => api.get<SiteSettings>('/settings').then((r) => r.data),
}

// Orders
export const ordersApi = {
  calculate: (payload: {
    items: { product_id: number; quantity: number; modifier_ids: number[] }[]
    promo_code?: string | null
    bonus_to_spend: number
  }) => api.post<OrderCalculation>('/orders/calculate', payload).then((r) => r.data),
  create: (payload: {
    items: { product_id: number; quantity: number; modifier_ids: number[] }[]
    promo_code?: string | null
    bonus_to_spend: number
    delivery_type: DeliveryType
    delivery_address?: string | null
    pickup_time?: string | null
    comment?: string | null
  }) => api.post<Order>('/orders', payload).then((r) => r.data),
  myOrders: (page = 1, page_size = 10) =>
    api.get<PaginatedOrders>('/orders/my', { params: { page, page_size } }).then((r) => r.data),
}

// Bookings
export const bookingsApi = {
  create: (payload: {
    guest_name: string
    guest_phone: string
    guests_count: number
    booking_datetime: string
    comment?: string
  }) => api.post<Booking>('/bookings', payload).then((r) => r.data),
  myBookings: () => api.get<Booking[]>('/bookings').then((r) => r.data),
}

// Admin & Barista
export const adminApi = {
  getDashboard: (period: 'day' | 'week' | 'month') =>
    api.get<DashboardData>('/admin/dashboard', { params: { period } }).then((r) => r.data),
  listOrders: () => api.get<Order[]>('/admin/orders').then((r) => r.data),
  updateOrderStatus: (orderId: string, status: OrderStatus) =>
    api.patch<Order>(`/admin/orders/${orderId}/status`, { status }).then((r) => r.data),
  listProducts: () => api.get<Product[]>('/admin/products').then((r) => r.data),
  createProduct: (payload: {
    category_id: number
    name: string
    description: string
    base_price: number
    weight_grams: number
    calories: number
    image_url: string
    is_available: boolean
    modifiers: { group_name: string; name: string; price_delta: number; is_required: boolean }[]
  }) => api.post<Product>('/admin/products', payload).then((r) => r.data),
  updateProduct: (
    id: number,
    payload: Partial<{
      category_id: number
      name: string
      description: string
      base_price: number
      weight_grams: number
      calories: number
      image_url: string
      is_available: boolean
      modifiers: { group_name: string; name: string; price_delta: number; is_required: boolean }[]
    }>,
  ) => api.put<Product>(`/admin/products/${id}`, payload).then((r) => r.data),
  deleteProduct: (id: number) => api.delete(`/admin/products/${id}`),
  toggleStopList: (id: number, is_available: boolean) =>
    api.patch<Product>(`/admin/products/${id}/stop-list`, { is_available }).then((r) => r.data),
  uploadImage: (file: File) => {
    const formData = new FormData()
    formData.append('file', file)
    return api
      .post<{ url: string }>('/admin/upload', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      })
      .then((r) => r.data)
  },
  listCategories: () => api.get<Category[]>('/admin/categories').then((r) => r.data),
  createCategory: (payload: { name: string; slug: string; sort_order: number }) =>
    api.post<Category>('/admin/categories', payload).then((r) => r.data),
  listBookings: () => api.get<Booking[]>('/admin/bookings').then((r) => r.data),
  updateBookingStatus: (id: number, status: BookingStatus) =>
    api.patch<Booking>(`/admin/bookings/${id}/status`, { status }).then((r) => r.data),
  listPromoCodes: () => api.get<PromoCode[]>('/admin/promo-codes').then((r) => r.data),
  createPromoCode: (payload: {
    code: string
    discount_percent: number
    min_order_amount: number
    max_uses: number
  }) => api.post<PromoCode>('/admin/promo-codes', payload).then((r) => r.data),
  togglePromoCode: (id: number) =>
    api.patch<PromoCode>(`/admin/promo-codes/${id}/toggle`).then((r) => r.data),
  updateSettings: (settings: SiteSettings) =>
    api.put<SiteSettings>('/admin/settings', { settings }).then((r) => r.data),
}

export function extractErrorMessage(error: unknown): string {
  if (axios.isAxiosError(error)) {
    const detail = error.response?.data?.detail
    if (typeof detail === 'string') return detail
    if (Array.isArray(detail) && detail[0]?.msg) return String(detail[0].msg)
  }
  return 'Произошла ошибка. Попробуйте ещё раз.'
}
