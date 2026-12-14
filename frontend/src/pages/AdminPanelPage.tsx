import { useCallback, useEffect, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import {
  BarChart3,
  Bell,
  CalendarDays,
  Check,
  Edit3,
  Globe,
  Kanban,
  Plus,
  Tag,
  Trash2,
  Upload,
  UtensilsCrossed,
  X,
} from 'lucide-react'
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { adminApi, authApi, extractErrorMessage, menuApi } from '../api/client'
import type { OrderStatus, Product, SiteSettings } from '../api/types'
import { useOrderWebSocket, type WsOrderEvent } from '../api/useWebSocket'
import { useAuthStore } from '../store/authStore'

type AdminTab = 'dashboard' | 'kanban' | 'menu' | 'cms' | 'bookings_promos'

const KANBAN_COLUMNS: { status: OrderStatus; title: string; next?: OrderStatus; nextLabel?: string }[] = [
  { status: 'pending', title: 'Новые', next: 'accepted', nextLabel: 'Принять заказ' },
  { status: 'accepted', title: 'Приняты', next: 'preparing', nextLabel: 'Начать готовить' },
  { status: 'preparing', title: 'Готовятся', next: 'ready', nextLabel: 'Готово к выдаче' },
  { status: 'ready', title: 'Готовы', next: 'completed', nextLabel: 'Выдать (+5% кэшбэк)' },
]

function playNewOrderSound() {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
    const ctx = new AudioCtx()
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = 'sine'
    osc.frequency.setValueAtTime(880, ctx.currentTime)
    osc.frequency.exponentialRampToValueAtTime(1174.66, ctx.currentTime + 0.18)
    gain.gain.setValueAtTime(0.15, ctx.currentTime)
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.4)
    osc.connect(gain)
    gain.connect(ctx.destination)
    osc.start()
    osc.stop(ctx.currentTime + 0.4)
  } catch {
    // Ignore autoplay restriction if user hasn't interacted yet
  }
}

export function AdminPanelPage() {
  const queryClient = useQueryClient()
  const { user, setAuth } = useAuthStore()
  const isStaff = user?.role === 'admin' || user?.role === 'barista'
  const isAdmin = user?.role === 'admin'

  const [tab, setTab] = useState<AdminTab>('kanban')
  const [period, setPeriod] = useState<'week' | 'month'>('week')
  const [loginError, setLoginError] = useState<string | null>(null)
  const [newOrderFlash, setNewOrderFlash] = useState(false)

  // Live WebSocket for barista Kanban
  const { connected: wsConnected } = useOrderWebSocket(
    isStaff ? '/api/v1/ws/barista/orders' : null,
    useCallback(
      (evt: WsOrderEvent) => {
        if (evt.event === 'order_created') {
          playNewOrderSound()
          setNewOrderFlash(true)
          window.setTimeout(() => setNewOrderFlash(false), 3000)
        }
        queryClient.invalidateQueries({ queryKey: ['admin-orders'] })
        queryClient.invalidateQueries({ queryKey: ['admin-dashboard'] })
      },
      [queryClient],
    ),
  )

  const handleDemoLogin = async (role: 'admin' | 'barista') => {
    setLoginError(null)
    try {
      const creds =
        role === 'admin'
          ? { phone: '+79990000001', password: 'admin123' }
          : { phone: '+79990000002', password: 'barista123' }
      const res = await authApi.login(creds)
      setAuth(res.access_token, res.refresh_token, res.user)
      queryClient.invalidateQueries()
    } catch (err) {
      setLoginError(extractErrorMessage(err))
    }
  }

  // Queries
  const { data: dashboard } = useQuery({
    queryKey: ['admin-dashboard', period],
    queryFn: () => adminApi.getDashboard(period),
    enabled: isStaff && tab === 'dashboard',
  })

  const { data: orders = [] } = useQuery({
    queryKey: ['admin-orders'],
    queryFn: adminApi.listOrders,
    enabled: isStaff && tab === 'kanban',
    refetchInterval: 15000,
  })

  const { data: products = [] } = useQuery({
    queryKey: ['admin-products'],
    queryFn: adminApi.listProducts,
    enabled: isStaff && tab === 'menu',
  })

  const { data: categories = [] } = useQuery({
    queryKey: ['admin-categories'],
    queryFn: adminApi.listCategories,
    enabled: isStaff && tab === 'menu',
  })

  const { data: bookings = [] } = useQuery({
    queryKey: ['admin-bookings'],
    queryFn: adminApi.listBookings,
    enabled: isStaff && tab === 'bookings_promos',
  })

  const { data: promoCodes = [] } = useQuery({
    queryKey: ['admin-promos'],
    queryFn: adminApi.listPromoCodes,
    enabled: isStaff && tab === 'bookings_promos',
  })

  const { data: siteSettings } = useQuery({
    queryKey: ['settings'],
    queryFn: menuApi.getSettings,
    enabled: isStaff && tab === 'cms',
  })

  // CMS state
  const [cmsForm, setCmsForm] = useState<SiteSettings>({})
  const [cmsSaved, setCmsSaved] = useState(false)
  useEffect(() => {
    if (siteSettings) setCmsForm(siteSettings)
  }, [siteSettings])

  // Menu editor modal/form state
  const [editingProduct, setEditingProduct] = useState<Product | null>(null)
  const [showProductForm, setShowProductForm] = useState(false)
  const [prodName, setProdName] = useState('')
  const [prodDesc, setProdDesc] = useState('')
  const [prodCatId, setProdCatId] = useState<number>(1)
  const [prodPrice, setProdPrice] = useState('290')
  const [prodWeight, setProdWeight] = useState('250')
  const [prodCalories, setProdCalories] = useState('150')
  const [prodImage, setProdImage] = useState('')
  const [prodModifiers, setProdModifiers] = useState<
    { group_name: string; name: string; price_delta: number; is_required: boolean }[]
  >([])
  const [catName, setCatName] = useState('')
  const [catSlug, setCatSlug] = useState('')
  const [actionMsg, setActionMsg] = useState<string | null>(null)

  // Promo form state
  const [promoCode, setPromoCode] = useState('')
  const [promoDiscount, setPromoDiscount] = useState('10')
  const [promoMinOrder, setPromoMinOrder] = useState('300')
  const [promoMaxUses, setPromoMaxUses] = useState('100')

  const openCreateProduct = () => {
    setEditingProduct(null)
    setProdName('')
    setProdDesc('')
    setProdCatId(categories[0]?.id || 1)
    setProdPrice('290')
    setProdWeight('250')
    setProdCalories('150')
    setProdImage('')
    setProdModifiers([])
    setShowProductForm(true)
  }

  const openEditProduct = (p: Product) => {
    setEditingProduct(p)
    setProdName(p.name)
    setProdDesc(p.description)
    setProdCatId(p.category_id)
    setProdPrice(String(Number(p.base_price)))
    setProdWeight(String(p.weight_grams))
    setProdCalories(String(p.calories))
    setProdImage(p.image_url)
    setProdModifiers(
      p.modifiers.map((m) => ({
        group_name: m.group_name,
        name: m.name,
        price_delta: Number(m.price_delta),
        is_required: m.is_required,
      })),
    )
    setShowProductForm(true)
  }

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault()
    setActionMsg(null)
    const payload = {
      category_id: prodCatId,
      name: prodName,
      description: prodDesc,
      base_price: Number(prodPrice),
      weight_grams: Number(prodWeight),
      calories: Number(prodCalories),
      image_url: prodImage,
      is_available: editingProduct ? editingProduct.is_available : true,
      modifiers: prodModifiers,
    }
    try {
      if (editingProduct) {
        await adminApi.updateProduct(editingProduct.id, payload)
      } else {
        await adminApi.createProduct(payload)
      }
      setShowProductForm(false)
      queryClient.invalidateQueries({ queryKey: ['admin-products'] })
      queryClient.invalidateQueries({ queryKey: ['menu'] })
    } catch (err) {
      setActionMsg(extractErrorMessage(err))
    }
  }

  const handleImageUpload = async (file: File) => {
    try {
      const { url } = await adminApi.uploadImage(file)
      setProdImage(url)
    } catch (err) {
      setActionMsg(extractErrorMessage(err))
    }
  }

  const handleCreateCategory = async (e: React.FormEvent) => {
    e.preventDefault()
    try {
      await adminApi.createCategory({
        name: catName,
        slug: catSlug.toLowerCase().trim(),
        sort_order: categories.length + 1,
      })
      setCatName('')
      setCatSlug('')
      queryClient.invalidateQueries({ queryKey: ['admin-categories'] })
      queryClient.invalidateQueries({ queryKey: ['menu'] })
    } catch (err) {
      setActionMsg(extractErrorMessage(err))
    }
  }

  const handleSaveCms = async (e: React.FormEvent) => {
    e.preventDefault()
    await adminApi.updateSettings(cmsForm)
    setCmsSaved(true)
    queryClient.invalidateQueries({ queryKey: ['settings'] })
    window.setTimeout(() => setCmsSaved(false), 2500)
  }

  const handleCreatePromo = async (e: React.FormEvent) => {
    e.preventDefault()
    try {
      await adminApi.createPromoCode({
        code: promoCode.toUpperCase().trim(),
        discount_percent: Number(promoDiscount),
        min_order_amount: Number(promoMinOrder),
        max_uses: Number(promoMaxUses),
      })
      setPromoCode('')
      queryClient.invalidateQueries({ queryKey: ['admin-promos'] })
    } catch (err) {
      setActionMsg(extractErrorMessage(err))
    }
  }

  if (!isStaff) {
    return (
      <main className="max-w-lg mx-auto px-4 py-16">
        <div className="bg-white rounded-2xl border border-[#EAE2D7] p-8 text-center space-y-5 shadow-xs">
          <h1 className="font-display text-2xl font-bold">Панель бариста и администратора</h1>
          <p className="text-sm text-[#1C1917]/65">
            Доступ защищён и открыт только для ролей <strong>barista</strong> и{' '}
            <strong>admin</strong>. На тестовом стенде можно воспользоваться быстрым демо-входом:
          </p>
          {loginError && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs">
              {loginError}
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => handleDemoLogin('admin')}
              className="py-3 px-4 rounded-2xl bg-[#9A3412] text-white font-semibold hover:bg-[#7C2D12] cursor-pointer"
            >
              Демо-вход: Админ
            </button>
            <button
              type="button"
              onClick={() => handleDemoLogin('barista')}
              className="py-3 px-4 rounded-2xl bg-[#1C1917] text-white font-semibold hover:bg-[#332E2B] cursor-pointer"
            >
              Демо-вход: Бариста
            </button>
          </div>
        </div>
      </main>
    )
  }

  const tabs: { id: AdminTab; label: string; icon: React.ReactNode }[] = [
    { id: 'kanban', label: 'Активные заказы', icon: <Kanban className="w-4 h-4" /> },
    { id: 'dashboard', label: 'Дашборд аналитики', icon: <BarChart3 className="w-4 h-4" /> },
    { id: 'menu', label: 'Меню и стоп-лист', icon: <UtensilsCrossed className="w-4 h-4" /> },
    { id: 'cms', label: 'Редактор сайта', icon: <Globe className="w-4 h-4" /> },
    { id: 'bookings_promos', label: 'Брони и промокоды', icon: <CalendarDays className="w-4 h-4" /> },
  ]

  return (
    <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 pb-24 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold">Панель управления BrewFlow</h1>
          <p className="text-xs text-[#1C1917]/60 mt-0.5">
            Вы вошли как {user.name} ({user.role})
          </p>
        </div>
        <div
          className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-2xl text-xs font-medium border transition-colors ${
            newOrderFlash
              ? 'bg-[#9A3412] text-white border-[#9A3412] animate-bounce'
              : 'bg-white text-[#1C1917] border-[#EAE2D7]'
          }`}
        >
          <Bell className="w-4 h-4" />
          <span>{newOrderFlash ? 'Новый заказ!' : wsConnected ? 'Live WebSocket активен' : 'Подключение...'}</span>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl text-sm font-medium whitespace-nowrap transition-colors cursor-pointer ${
              tab === t.id
                ? 'bg-[#9A3412] text-white'
                : 'bg-white text-[#1C1917] border border-[#EAE2D7] hover:border-[#9A3412]'
            }`}
          >
            {t.icon}
            <span>{t.label}</span>
          </button>
        ))}
      </div>

      {actionMsg && (
        <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-sm">
          {actionMsg}
        </div>
      )}

      {/* TAB 1: KANBAN */}
      {tab === 'kanban' && (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
          {KANBAN_COLUMNS.map((col) => {
            const colOrders = orders.filter((o) => o.status === col.status)
            return (
              <div
                key={col.status}
                className="bg-white rounded-2xl border border-[#EAE2D7] p-4 space-y-3 min-h-[380px]"
              >
                <div className="flex items-center justify-between pb-2 border-b border-[#F3ECE2]">
                  <h2 className="font-semibold text-sm uppercase tracking-wider text-[#1C1917]/70">
                    {col.title}
                  </h2>
                  <span className="px-2 py-0.5 rounded-full bg-[#FAF8F5] text-xs font-bold">
                    {colOrders.length}
                  </span>
                </div>

                {colOrders.length === 0 ? (
                  <div className="text-xs text-[#1C1917]/40 py-8 text-center">Пусто</div>
                ) : (
                  colOrders.map((order) => (
                    <div
                      key={order.id}
                      className="p-3.5 rounded-xl bg-[#FAF8F5] border border-[#EAE2D7] space-y-2.5"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-sm">{order.order_number}</span>
                        <span className="font-semibold text-sm text-[#9A3412]">
                          {Number(order.total_amount).toFixed(0)} ₽
                        </span>
                      </div>
                      <div className="text-xs text-[#1C1917]/65">
                        {order.customer_name || 'Гость'} •{' '}
                        {order.delivery_type === 'pickup'
                          ? `Самовывоз (${order.pickup_time || 'скоро'})`
                          : `Доставка: ${order.delivery_address}`}
                      </div>
                      <ul className="text-xs space-y-1 border-t border-[#EAE2D7] pt-2">
                        {order.items.map((item) => (
                          <li key={item.id}>
                            <strong>{item.quantity}×</strong> {item.product_name_snapshot}
                            {item.selected_modifiers.length > 0 && (
                              <span className="text-[#1C1917]/55">
                                {' '}
                                ({item.selected_modifiers.map((m) => m.name).join(', ')})
                              </span>
                            )}
                          </li>
                        ))}
                      </ul>
                      {order.comment && (
                        <div className="text-xs italic text-[#9A3412]">«{order.comment}»</div>
                      )}
                      <div className="flex gap-2 pt-1">
                        {col.next && (
                          <button
                            type="button"
                            onClick={async () => {
                              await adminApi.updateOrderStatus(order.id, col.next!)
                              queryClient.invalidateQueries({ queryKey: ['admin-orders'] })
                            }}
                            className="flex-1 py-2.5 px-3 rounded-xl bg-[#9A3412] text-white text-xs font-semibold hover:bg-[#7C2D12] cursor-pointer"
                          >
                            {col.nextLabel}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={async () => {
                            await adminApi.updateOrderStatus(order.id, 'canceled')
                            queryClient.invalidateQueries({ queryKey: ['admin-orders'] })
                          }}
                          className="p-2 rounded-xl border border-[#E5DDD2] text-[#1C1917]/50 hover:text-red-600 cursor-pointer"
                          title="Отменить заказ"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            )
          })}
        </div>
      )}

      {/* TAB 2: ANALYTICS DASHBOARD */}
      {tab === 'dashboard' && (
        <div className="space-y-6">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setPeriod('week')}
              className={`px-4 py-2 rounded-xl text-sm font-medium cursor-pointer ${
                period === 'week' ? 'bg-[#1C1917] text-white' : 'bg-white border border-[#EAE2D7]'
              }`}
            >
              За 7 дней
            </button>
            <button
              type="button"
              onClick={() => setPeriod('month')}
              className={`px-4 py-2 rounded-xl text-sm font-medium cursor-pointer ${
                period === 'month' ? 'bg-[#1C1917] text-white' : 'bg-white border border-[#EAE2D7]'
              }`}
            >
              За 30 дней
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="bg-white rounded-2xl border border-[#EAE2D7] p-5">
              <div className="text-xs text-[#1C1917]/55 uppercase">Выручка</div>
              <div className="text-3xl font-bold mt-1">
                {dashboard ? Number(dashboard.revenue).toFixed(0) : '0'} ₽
              </div>
            </div>
            <div className="bg-white rounded-2xl border border-[#EAE2D7] p-5">
              <div className="text-xs text-[#1C1917]/55 uppercase">Заказов</div>
              <div className="text-3xl font-bold mt-1">{dashboard?.orders_count ?? 0}</div>
            </div>
            <div className="bg-white rounded-2xl border border-[#EAE2D7] p-5">
              <div className="text-xs text-[#1C1917]/55 uppercase">Средний чек</div>
              <div className="text-3xl font-bold mt-1">
                {dashboard ? Number(dashboard.average_check).toFixed(0) : '0'} ₽
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-8 bg-white rounded-2xl border border-[#EAE2D7] p-6">
              <h3 className="font-semibold mb-4">Динамика продаж по дням</h3>
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart
                    data={(dashboard?.daily_sales || []).map((d) => ({
                      ...d,
                      revenueNum: Number(d.revenue),
                    }))}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#EFE8DF" />
                    <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Line
                      type="monotone"
                      dataKey="revenueNum"
                      name="Выручка (₽)"
                      stroke="#9A3412"
                      strokeWidth={3}
                      dot={{ r: 4 }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="lg:col-span-4 bg-white rounded-2xl border border-[#EAE2D7] p-6 space-y-4">
              <h3 className="font-semibold">Топ-5 популярных блюд</h3>
              {(dashboard?.top_products || []).length === 0 ? (
                <p className="text-sm text-[#1C1917]/50">Пока нет данных о продажах.</p>
              ) : (
                <div className="space-y-3">
                  {dashboard!.top_products.map((item, idx) => (
                    <div
                      key={item.product_id}
                      className="flex items-center justify-between text-sm pb-2 border-b last:border-b-0 border-[#F3ECE2]"
                    >
                      <div>
                        <span className="font-bold text-[#9A3412] mr-2">#{idx + 1}</span>
                        <span className="font-medium">{item.product_name}</span>
                        <div className="text-xs text-[#1C1917]/50">
                          Продано: {item.quantity_sold} шт.
                        </div>
                      </div>
                      <span className="font-semibold">{Number(item.revenue).toFixed(0)} ₽</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: MENU BUILDER & STOP-LIST */}
      {tab === 'menu' && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-display text-2xl font-bold">Конструктор меню и стоп-лист</h2>
            {isAdmin && (
              <button
                type="button"
                onClick={openCreateProduct}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-[#9A3412] text-white text-sm font-semibold hover:bg-[#7C2D12] cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                Добавить блюдо
              </button>
            )}
          </div>

          {isAdmin && (
            <form
              onSubmit={handleCreateCategory}
              className="bg-white rounded-2xl border border-[#EAE2D7] p-4 flex flex-wrap items-end gap-3"
            >
              <div>
                <label className="block text-xs text-[#1C1917]/60 mb-1">Новая категория</label>
                <input
                  type="text"
                  required
                  value={catName}
                  onChange={(e) => setCatName(e.target.value)}
                  placeholder="Сезонное меню"
                  className="px-3 py-2 rounded-xl border border-[#E5DDD2] bg-[#FAF8F5] text-sm"
                />
              </div>
              <div>
                <label className="block text-xs text-[#1C1917]/60 mb-1">Slug (латиницей)</label>
                <input
                  type="text"
                  required
                  value={catSlug}
                  onChange={(e) => setCatSlug(e.target.value)}
                  placeholder="seasonal"
                  className="px-3 py-2 rounded-xl border border-[#E5DDD2] bg-[#FAF8F5] text-sm"
                />
              </div>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-[#1C1917] text-white text-sm font-medium cursor-pointer"
              >
                Создать категорию
              </button>
            </form>
          )}

          {showProductForm && isAdmin && (
            <form
              onSubmit={handleSaveProduct}
              className="bg-white rounded-2xl border border-[#9A3412]/40 p-6 space-y-4 shadow-sm"
            >
              <div className="flex items-center justify-between">
                <h3 className="font-semibold text-lg">
                  {editingProduct ? `Редактирование: ${editingProduct.name}` : 'Новое блюдо'}
                </h3>
                <button
                  type="button"
                  onClick={() => setShowProductForm(false)}
                  className="p-1.5 rounded-lg hover:bg-[#FAF8F5] cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs text-[#1C1917]/60 mb-1">Название</label>
                  <input
                    type="text"
                    required
                    value={prodName}
                    onChange={(e) => setProdName(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-[#E5DDD2] bg-[#FAF8F5] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#1C1917]/60 mb-1">Категория</label>
                  <select
                    value={prodCatId}
                    onChange={(e) => setProdCatId(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-xl border border-[#E5DDD2] bg-[#FAF8F5] text-sm"
                  >
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs text-[#1C1917]/60 mb-1">Базовая цена (₽)</label>
                  <input
                    type="number"
                    required
                    min={1}
                    value={prodPrice}
                    onChange={(e) => setProdPrice(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-[#E5DDD2] bg-[#FAF8F5] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#1C1917]/60 mb-1">Вес / объём (г/мл)</label>
                  <input
                    type="number"
                    value={prodWeight}
                    onChange={(e) => setProdWeight(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-[#E5DDD2] bg-[#FAF8F5] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#1C1917]/60 mb-1">Калории (ккал)</label>
                  <input
                    type="number"
                    value={prodCalories}
                    onChange={(e) => setProdCalories(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-[#E5DDD2] bg-[#FAF8F5] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#1C1917]/60 mb-1">URL фото или загрузка</label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={prodImage}
                      onChange={(e) => setProdImage(e.target.value)}
                      placeholder="https://..."
                      className="flex-1 px-3 py-2 rounded-xl border border-[#E5DDD2] bg-[#FAF8F5] text-sm"
                    />
                    <label className="px-3 py-2 rounded-xl bg-[#F0EAE1] hover:bg-[#E5DDD2] cursor-pointer flex items-center">
                      <Upload className="w-4 h-4" />
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => {
                          const file = e.target.files?.[0]
                          if (file) handleImageUpload(file)
                        }}
                      />
                    </label>
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-xs text-[#1C1917]/60 mb-1">Описание</label>
                <textarea
                  rows={2}
                  value={prodDesc}
                  onChange={(e) => setProdDesc(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[#E5DDD2] bg-[#FAF8F5] text-sm"
                />
              </div>

              {/* Modifiers editor */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#1C1917]/70">Модификаторы</span>
                  <button
                    type="button"
                    onClick={() =>
                      setProdModifiers((prev) => [
                        ...prev,
                        { group_name: 'Сироп', name: '', price_delta: 40, is_required: false },
                      ])
                    }
                    className="text-xs font-semibold text-[#9A3412] cursor-pointer"
                  >
                    + Добавить модификатор
                  </button>
                </div>
                {prodModifiers.map((mod, idx) => (
                  <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                    <input
                      type="text"
                      placeholder="Группа (Молоко)"
                      value={mod.group_name}
                      onChange={(e) =>
                        setProdModifiers((prev) =>
                          prev.map((m, i) => (i === idx ? { ...m, group_name: e.target.value } : m)),
                        )
                      }
                      className="col-span-3 px-2.5 py-1.5 rounded-lg border border-[#E5DDD2] text-xs"
                    />
                    <input
                      type="text"
                      placeholder="Название"
                      value={mod.name}
                      onChange={(e) =>
                        setProdModifiers((prev) =>
                          prev.map((m, i) => (i === idx ? { ...m, name: e.target.value } : m)),
                        )
                      }
                      className="col-span-4 px-2.5 py-1.5 rounded-lg border border-[#E5DDD2] text-xs"
                    />
                    <input
                      type="number"
                      placeholder="+₽"
                      value={mod.price_delta}
                      onChange={(e) =>
                        setProdModifiers((prev) =>
                          prev.map((m, i) =>
                            i === idx ? { ...m, price_delta: Number(e.target.value) } : m,
                          ),
                        )
                      }
                      className="col-span-2 px-2.5 py-1.5 rounded-lg border border-[#E5DDD2] text-xs"
                    />
                    <label className="col-span-2 flex items-center gap-1 text-xs">
                      <input
                        type="checkbox"
                        checked={mod.is_required}
                        onChange={(e) =>
                          setProdModifiers((prev) =>
                            prev.map((m, i) =>
                              i === idx ? { ...m, is_required: e.target.checked } : m,
                            ),
                          )
                        }
                      />
                      Обяз.
                    </label>
                    <button
                      type="button"
                      onClick={() =>
                        setProdModifiers((prev) => prev.filter((_, i) => i !== idx))
                      }
                      className="col-span-1 text-red-500 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>

              <button
                type="submit"
                className="px-6 py-2.5 rounded-xl bg-[#9A3412] text-white text-sm font-semibold hover:bg-[#7C2D12] cursor-pointer"
              >
                Сохранить блюдо
              </button>
            </form>
          )}

          <div className="bg-white rounded-2xl border border-[#EAE2D7] overflow-hidden">
            <div className="divide-y divide-[#F3ECE2]">
              {products.map((p) => (
                <div
                  key={p.id}
                  className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    {p.image_url && (
                      <img
                        src={p.image_url}
                        alt={p.name}
                        className="w-12 h-12 rounded-xl object-cover shrink-0"
                      />
                    )}
                    <div className="min-w-0">
                      <div className="font-semibold text-sm truncate">{p.name}</div>
                      <div className="text-xs text-[#1C1917]/55">
                        {Number(p.base_price).toFixed(0)} ₽ • {p.weight_grams} г/мл • модификаторов:{' '}
                        {p.modifiers.length}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    <button
                      type="button"
                      onClick={async () => {
                        await adminApi.toggleStopList(p.id, !p.is_available)
                        queryClient.invalidateQueries({ queryKey: ['admin-products'] })
                        queryClient.invalidateQueries({ queryKey: ['menu'] })
                      }}
                      className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                        p.is_available
                          ? 'bg-emerald-100 text-emerald-800 hover:bg-emerald-200'
                          : 'bg-red-100 text-red-800 hover:bg-red-200'
                      }`}
                    >
                      {p.is_available ? 'В наличии' : 'В стоп-листе'}
                    </button>

                    {isAdmin && (
                      <>
                        <button
                          type="button"
                          onClick={() => openEditProduct(p)}
                          className="p-2 rounded-xl border border-[#EAE2D7] hover:bg-[#FAF8F5] cursor-pointer"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await adminApi.deleteProduct(p.id)
                            queryClient.invalidateQueries({ queryKey: ['admin-products'] })
                            queryClient.invalidateQueries({ queryKey: ['menu'] })
                          }}
                          className="p-2 rounded-xl border border-[#EAE2D7] text-red-600 hover:bg-red-50 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: NO-CODE CMS */}
      {tab === 'cms' && (
        <form
          onSubmit={handleSaveCms}
          className="bg-white rounded-2xl border border-[#EAE2D7] p-6 space-y-4 max-w-3xl"
        >
          <h2 className="font-display text-2xl font-bold">Редактор сайта (No-Code CMS)</h2>
          <p className="text-xs text-[#1C1917]/60">
            Изменения мгновенно обновляют витрину сайта и сбрасывают кэш Redis.
          </p>

          {[
            { key: 'cafe_name', label: 'Название кофейни' },
            { key: 'hero_title', label: 'Заголовок главного баннера' },
            { key: 'hero_banner_url', label: 'URL изображения главного баннера' },
            { key: 'promo_banner_text', label: 'Текст верхней промо-строки' },
            { key: 'address', label: 'Адрес кофейни' },
            { key: 'working_hours', label: 'Часы работы' },
            { key: 'phone', label: 'Контактный телефон' },
          ].map((field) => (
            <div key={field.key}>
              <label className="block text-xs font-medium text-[#1C1917]/70 mb-1">
                {field.label}
              </label>
              <input
                type="text"
                disabled={!isAdmin}
                value={cmsForm[field.key] || ''}
                onChange={(e) => setCmsForm((prev) => ({ ...prev, [field.key]: e.target.value }))}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#E5DDD2] bg-[#FAF8F5] text-sm disabled:opacity-60"
              />
            </div>
          ))}

          {isAdmin && (
            <div className="flex items-center gap-3 pt-2">
              <button
                type="submit"
                className="px-6 py-3 rounded-2xl bg-[#9A3412] text-white font-semibold hover:bg-[#7C2D12] cursor-pointer"
              >
                Сохранить изменения
              </button>
              {cmsSaved && (
                <span className="text-sm text-emerald-700 font-medium flex items-center gap-1">
                  <Check className="w-4 h-4" /> Сохранено!
                </span>
              )}
            </div>
          )}
        </form>
      )}

      {/* TAB 5: BOOKINGS & PROMO CODES */}
      {tab === 'bookings_promos' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 bg-white rounded-2xl border border-[#EAE2D7] p-6 space-y-4">
            <h2 className="font-display text-xl font-bold">Брони столиков</h2>
            {bookings.length === 0 ? (
              <p className="text-sm text-[#1C1917]/50">Броней пока нет.</p>
            ) : (
              <div className="space-y-3">
                {bookings.map((b) => (
                  <div
                    key={b.id}
                    className="p-4 rounded-xl bg-[#FAF8F5] border border-[#EAE2D7] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="text-sm">
                      <div className="font-semibold">
                        {b.guest_name} ({b.guest_phone}) • {b.guests_count} гост.
                      </div>
                      <div className="text-xs text-[#1C1917]/65">
                        {new Date(b.booking_datetime).toLocaleString('ru-RU')}{' '}
                        {b.comment ? `• ${b.comment}` : ''}
                      </div>
                      <div className="text-xs mt-1 font-medium">Статус: {b.status}</div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {b.status !== 'confirmed' && (
                        <button
                          type="button"
                          onClick={async () => {
                            await adminApi.updateBookingStatus(b.id, 'confirmed')
                            queryClient.invalidateQueries({ queryKey: ['admin-bookings'] })
                          }}
                          className="px-3 py-1.5 rounded-xl bg-emerald-600 text-white text-xs font-semibold cursor-pointer"
                        >
                          Подтвердить
                        </button>
                      )}
                      {b.status !== 'canceled' && (
                        <button
                          type="button"
                          onClick={async () => {
                            await adminApi.updateBookingStatus(b.id, 'canceled')
                            queryClient.invalidateQueries({ queryKey: ['admin-bookings'] })
                          }}
                          className="px-3 py-1.5 rounded-xl bg-red-100 text-red-700 text-xs font-semibold cursor-pointer"
                        >
                          Отменить
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="lg:col-span-5 bg-white rounded-2xl border border-[#EAE2D7] p-6 space-y-5">
            <h2 className="font-display text-xl font-bold flex items-center gap-2">
              <Tag className="w-5 h-5 text-[#9A3412]" />
              Промокоды
            </h2>

            {isAdmin && (
              <form onSubmit={handleCreatePromo} className="space-y-3 pb-4 border-b border-[#F3ECE2]">
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    required
                    value={promoCode}
                    onChange={(e) => setPromoCode(e.target.value)}
                    placeholder="Код (SPRING20)"
                    className="px-3 py-2 rounded-xl border border-[#E5DDD2] bg-[#FAF8F5] text-sm uppercase"
                  />
                  <input
                    type="number"
                    required
                    min={1}
                    max={90}
                    value={promoDiscount}
                    onChange={(e) => setPromoDiscount(e.target.value)}
                    placeholder="Скидка %"
                    className="px-3 py-2 rounded-xl border border-[#E5DDD2] bg-[#FAF8F5] text-sm"
                  />
                  <input
                    type="number"
                    min={0}
                    value={promoMinOrder}
                    onChange={(e) => setPromoMinOrder(e.target.value)}
                    placeholder="Мин. чек ₽"
                    className="px-3 py-2 rounded-xl border border-[#E5DDD2] bg-[#FAF8F5] text-sm"
                  />
                  <input
                    type="number"
                    min={1}
                    value={promoMaxUses}
                    onChange={(e) => setPromoMaxUses(e.target.value)}
                    placeholder="Лимит исп."
                    className="px-3 py-2 rounded-xl border border-[#E5DDD2] bg-[#FAF8F5] text-sm"
                  />
                </div>
                <button
                  type="submit"
                  className="w-full py-2.5 rounded-xl bg-[#9A3412] text-white text-sm font-semibold cursor-pointer"
                >
                  Создать промокод
                </button>
              </form>
            )}

            <div className="space-y-2.5">
              {promoCodes.map((p) => (
                <div
                  key={p.id}
                  className="p-3 rounded-xl bg-[#FAF8F5] border border-[#EAE2D7] flex items-center justify-between text-sm"
                >
                  <div>
                    <div className="font-bold">
                      {p.code} <span className="text-[#9A3412]">−{p.discount_percent}%</span>
                    </div>
                    <div className="text-xs text-[#1C1917]/55">
                      От {Number(p.min_order_amount).toFixed(0)} ₽ • Исп.: {p.used_count}/{p.max_uses}
                    </div>
                  </div>
                  {isAdmin && (
                    <button
                      type="button"
                      onClick={async () => {
                        await adminApi.togglePromoCode(p.id)
                        queryClient.invalidateQueries({ queryKey: ['admin-promos'] })
                      }}
                      className={`px-3 py-1 rounded-xl text-xs font-semibold cursor-pointer ${
                        p.is_active ? 'bg-emerald-100 text-emerald-800' : 'bg-gray-200 text-gray-600'
                      }`}
                    >
                      {p.is_active ? 'Активен' : 'Выкл'}
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </main>
  )
}

export const BaristaAdminPage = AdminPanelPage
