import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from 'react-router-dom'
import {
  CalendarDays,
  CheckCircle2,
  Clock,
  Coffee,
  LogOut,
  RotateCcw,
  Sparkles,
} from 'lucide-react'
import { authApi, bookingsApi, extractErrorMessage, menuApi, ordersApi } from '../api/client'
import type { Order, OrderStatus } from '../api/types'
import { useOrderWebSocket } from '../api/useWebSocket'
import { useAuthStore } from '../store/authStore'
import { useCartStore } from '../store/cartStore'

const STATUS_STEPS: { key: OrderStatus; label: string }[] = [
  { key: 'pending', label: 'Создан' },
  { key: 'accepted', label: 'Принят' },
  { key: 'preparing', label: 'Готовится' },
  { key: 'ready', label: 'Готов к выдаче' },
  { key: 'completed', label: 'Выдан' },
]

const STATUS_LABELS: Record<OrderStatus, string> = {
  pending: 'Ожидает',
  accepted: 'Принят',
  preparing: 'Готовится',
  ready: 'Готов',
  completed: 'Выдан',
  canceled: 'Отменён',
}

export function ProfilePage() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { user, setAuth, logout } = useAuthStore()
  const { activeOrderId, setActiveOrderId, addItem, clearCart, openDrawer } = useCartStore()

  const [mode, setMode] = useState<'login' | 'register'>('login')
  const [phone, setPhone] = useState('')
  const [password, setPassword] = useState('')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [authError, setAuthError] = useState<string | null>(null)
  const [authLoading, setAuthLoading] = useState(false)

  const { data: profile } = useQuery({
    queryKey: ['profile'],
    queryFn: authApi.me,
    enabled: Boolean(user),
  })

  const { data: ordersData } = useQuery({
    queryKey: ['my-orders'],
    queryFn: () => ordersApi.myOrders(1, 20),
    enabled: Boolean(user),
  })

  const { data: bookings = [] } = useQuery({
    queryKey: ['my-bookings'],
    queryFn: bookingsApi.myBookings,
    enabled: Boolean(user),
  })

  const { data: menuCategories = [] } = useQuery({
    queryKey: ['menu'],
    queryFn: menuApi.getMenu,
  })

  const orders = ordersData?.items || []
  const trackedOrder =
    orders.find((o) => o.id === activeOrderId) ||
    orders.find((o) => !['completed', 'canceled'].includes(o.status)) ||
    null

  const [liveStatus, setLiveStatus] = useState<OrderStatus | null>(null)

  const { connected } = useOrderWebSocket(
    trackedOrder ? `/api/v1/ws/orders/${trackedOrder.id}` : null,
    (evt) => {
      if (evt.status) {
        setLiveStatus(evt.status as OrderStatus)
        queryClient.invalidateQueries({ queryKey: ['my-orders'] })
        queryClient.invalidateQueries({ queryKey: ['profile'] })
      }
    },
  )

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setAuthError(null)
    setAuthLoading(true)
    try {
      const res =
        mode === 'login'
          ? await authApi.login({ phone, password })
          : await authApi.register({
              phone,
              password,
              name,
              email: email.trim() || undefined,
            })
      setAuth(res.access_token, res.refresh_token, res.user)
      queryClient.invalidateQueries()
    } catch (err) {
      setAuthError(extractErrorMessage(err))
    } finally {
      setAuthLoading(false)
    }
  }

  const handleDemoCustomerLogin = async () => {
    setAuthError(null)
    setAuthLoading(true)
    try {
      const res = await authApi.login({ phone: '+79990000003', password: 'guest123' })
      setAuth(res.access_token, res.refresh_token, res.user)
      queryClient.invalidateQueries()
    } catch (err) {
      setAuthError(extractErrorMessage(err))
    } finally {
      setAuthLoading(false)
    }
  }

  const handleRepeatOrder = (order: Order) => {
    const allProducts = menuCategories.flatMap((c) => c.products)
    clearCart()
    for (const item of order.items) {
      const product = allProducts.find((p) => p.id === item.product_id)
      if (product && product.is_available) {
        const modIds = new Set(item.selected_modifiers.map((m) => m.id))
        const mods = product.modifiers.filter((m) => modIds.has(m.id))
        addItem(product, mods, item.quantity)
      }
    }
    openDrawer()
    navigate('/')
  }

  if (!user) {
    return (
      <main className="max-w-md mx-auto px-4 py-12">
        <div className="bg-white rounded-2xl border border-[#EAE2D7] p-6 shadow-xs space-y-5">
          <div className="text-center">
            <h1 className="font-display text-2xl font-bold">
              {mode === 'login' ? 'Вход в аккаунт' : 'Регистрация'}
            </h1>
            <p className="text-xs text-[#1C1917]/60 mt-1">
              Дарим 100 приветственных бонусов при регистрации
            </p>
          </div>

          <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-[#FAF8F5] border border-[#EAE2D7]">
            <button
              type="button"
              onClick={() => setMode('login')}
              className={`py-2 rounded-lg text-sm font-medium cursor-pointer ${
                mode === 'login' ? 'bg-white shadow-xs text-[#1C1917]' : 'text-[#1C1917]/60'
              }`}
            >
              Вход
            </button>
            <button
              type="button"
              onClick={() => setMode('register')}
              className={`py-2 rounded-lg text-sm font-medium cursor-pointer ${
                mode === 'register' ? 'bg-white shadow-xs text-[#1C1917]' : 'text-[#1C1917]/60'
              }`}
            >
              Регистрация
            </button>
          </div>

          {authError && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs">
              {authError}
            </div>
          )}

          <form onSubmit={handleAuthSubmit} className="space-y-3.5">
            {mode === 'register' && (
              <>
                <div>
                  <label className="block text-xs font-medium text-[#1C1917]/70 mb-1">Имя</label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Иван"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#E5DDD2] bg-[#FAF8F5] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#1C1917]/70 mb-1">
                    Email (необязательно)
                  </label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="ivan@example.com"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#E5DDD2] bg-[#FAF8F5] text-sm"
                  />
                </div>
              </>
            )}

            <div>
              <label className="block text-xs font-medium text-[#1C1917]/70 mb-1">Телефон</label>
              <input
                type="tel"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+79990000003"
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#E5DDD2] bg-[#FAF8F5] text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#1C1917]/70 mb-1">Пароль</label>
              <input
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#E5DDD2] bg-[#FAF8F5] text-sm"
              />
            </div>

            <button
              type="submit"
              disabled={authLoading}
              className="w-full py-3 rounded-2xl bg-[#9A3412] text-white font-semibold hover:bg-[#7C2D12] disabled:opacity-50 cursor-pointer"
            >
              {authLoading
                ? 'Загрузка...'
                : mode === 'login'
                  ? 'Войти'
                  : 'Создать аккаунт (+100 Б)'}
            </button>
          </form>

          <button
            type="button"
            onClick={handleDemoCustomerLogin}
            className="w-full py-2.5 rounded-xl border border-[#E5DDD2] text-xs font-medium text-[#1C1917]/75 hover:bg-[#FAF8F5] cursor-pointer"
          >
            Быстрый демо-вход гостя (+79990000003)
          </button>
        </div>
      </main>
    )
  }

  const currentStatus =
    trackedOrder && liveStatus && trackedOrder.id === activeOrderId
      ? liveStatus
      : trackedOrder?.status
  const activeStepIdx = currentStatus
    ? STATUS_STEPS.findIndex((s) => s.key === currentStatus)
    : -1

  return (
    <main className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 pb-24 space-y-8">
      {/* Top Row: Virtual Loyalty Card & User Info */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 rounded-2xl bg-gradient-to-br from-[#1C1917] via-[#2C2420] to-[#9A3412] text-white p-6 shadow-lg flex flex-col justify-between min-h-[200px]">
          <div className="flex items-start justify-between">
            <div>
              <div className="text-xs uppercase tracking-widest text-white/70">
                BrewFlow Loyalty Card
              </div>
              <div className="font-display text-2xl font-bold mt-1">{profile?.name || user.name}</div>
              <div className="text-xs text-white/70">{user.phone}</div>
            </div>
            <Sparkles className="w-6 h-6 text-amber-300" />
          </div>

          <div className="mt-6 flex items-end justify-between">
            <div>
              <div className="text-xs text-white/70">Бонусный баланс</div>
              <div className="text-4xl font-bold">
                {profile?.bonus_balance ?? user.bonus_balance}{' '}
                <span className="text-lg font-normal text-white/80">Б</span>
              </div>
              <div className="text-xs text-white/70 mt-1">1 бонус = 1 ₽ • Кэшбэк 5% с заказов</div>
            </div>
            <button
              type="button"
              onClick={() => {
                logout()
                setActiveOrderId(null)
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-xs font-medium cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              Выйти
            </button>
          </div>
        </div>

        {/* Live Order Tracker */}
        <div className="lg:col-span-7 bg-white rounded-2xl border border-[#EAE2D7] p-6 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2 mb-4">
            <div className="flex items-center gap-2">
              <Coffee className="w-5 h-5 text-[#9A3412]" />
              <h2 className="font-display text-xl font-bold">Live-трекер заказа</h2>
            </div>
            {trackedOrder && (
              <span className="inline-flex items-center gap-1.5 text-xs px-2.5 py-1 rounded-full bg-[#FAF8F5] border border-[#EAE2D7]">
                <span
                  className={`w-2 h-2 rounded-full ${connected ? 'bg-emerald-500 animate-pulse' : 'bg-amber-400'}`}
                />
                {connected ? 'Live WebSocket' : 'Подключение...'}
              </span>
            )}
          </div>

          {trackedOrder ? (
            <div className="space-y-5">
              <div className="flex items-center justify-between text-sm">
                <span className="font-bold text-base">{trackedOrder.order_number}</span>
                <span className="px-3 py-1 rounded-full bg-[#9A3412]/10 text-[#9A3412] font-semibold text-xs">
                  {currentStatus ? STATUS_LABELS[currentStatus] : ''}
                </span>
              </div>

              <div className="grid grid-cols-5 gap-2">
                {STATUS_STEPS.map((step, idx) => {
                  const done = activeStepIdx >= idx
                  return (
                    <div key={step.key} className="space-y-1.5 text-center">
                      <div
                        className={`h-2 rounded-full transition-colors ${
                          done ? 'bg-[#9A3412]' : 'bg-[#EAE2D7]'
                        }`}
                      />
                      <div
                        className={`text-[11px] font-medium ${
                          done ? 'text-[#1C1917]' : 'text-[#1C1917]/40'
                        }`}
                      >
                        {step.label}
                      </div>
                    </div>
                  )
                })}
              </div>

              <div className="text-xs text-[#1C1917]/60">
                Сумма: <strong>{Number(trackedOrder.total_amount).toFixed(0)} ₽</strong> •{' '}
                {trackedOrder.delivery_type === 'pickup'
                  ? `Самовывоз (${trackedOrder.pickup_time || 'скоро'})`
                  : `Доставка: ${trackedOrder.delivery_address}`}
              </div>
            </div>
          ) : (
            <div className="py-6 text-sm text-[#1C1917]/55">
              Сейчас нет активных заказов. Оформите заказ в меню — здесь появится статус в реальном
              времени.
            </div>
          )}
        </div>
      </section>

      {/* Orders History & Bookings */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white rounded-2xl border border-[#EAE2D7] p-6 space-y-4">
          <h2 className="font-display text-xl font-bold">История заказов</h2>
          {orders.length === 0 ? (
            <p className="text-sm text-[#1C1917]/55">Заказов пока не было.</p>
          ) : (
            <div className="space-y-3">
              {orders.map((order) => (
                <div
                  key={order.id}
                  className="p-4 rounded-xl bg-[#FAF8F5] border border-[#EAE2D7] space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="font-semibold text-sm">
                      {order.order_number}{' '}
                      <span className="text-xs font-normal text-[#1C1917]/55">
                        • {new Date(order.created_at).toLocaleString('ru-RU')}
                      </span>
                    </div>
                    <span className="text-xs px-2.5 py-1 rounded-full bg-white border border-[#EAE2D7] font-medium">
                      {STATUS_LABELS[order.status]}
                    </span>
                  </div>

                  <div className="text-xs text-[#1C1917]/75 space-y-0.5">
                    {order.items.map((item) => (
                      <div key={item.id}>
                        {item.product_name_snapshot} × {item.quantity}
                      </div>
                    ))}
                  </div>

                  <div className="pt-2 flex items-center justify-between border-t border-[#EAE2D7]">
                    <span className="font-bold text-sm">
                      {Number(order.total_amount).toFixed(0)} ₽
                    </span>
                    <button
                      type="button"
                      onClick={() => handleRepeatOrder(order)}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#9A3412] hover:underline cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      Повторить заказ
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-5 bg-white rounded-2xl border border-[#EAE2D7] p-6 space-y-4">
          <h2 className="font-display text-xl font-bold flex items-center gap-2">
            <CalendarDays className="w-5 h-5 text-[#9A3412]" />
            Мои брони столиков
          </h2>
          {bookings.length === 0 ? (
            <p className="text-sm text-[#1C1917]/55">Активных броней пока нет.</p>
          ) : (
            <div className="space-y-3">
              {bookings.map((b) => (
                <div
                  key={b.id}
                  className="p-3.5 rounded-xl bg-[#FAF8F5] border border-[#EAE2D7] text-sm space-y-1"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-semibold flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5 text-[#9A3412]" />
                      {new Date(b.booking_datetime).toLocaleString('ru-RU')}
                    </span>
                    <span className="text-xs px-2 py-0.5 rounded-full bg-white border border-[#EAE2D7]">
                      {b.status === 'confirmed' ? (
                        <span className="inline-flex items-center gap-1 text-emerald-700">
                          <CheckCircle2 className="w-3 h-3" /> Подтверждена
                        </span>
                      ) : b.status === 'canceled' ? (
                        'Отменена'
                      ) : (
                        'Ожидает'
                      )}
                    </span>
                  </div>
                  <div className="text-xs text-[#1C1917]/65">
                    Гостей: {b.guests_count} {b.comment ? `• ${b.comment}` : ''}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>
    </main>
  )
}
