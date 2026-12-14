import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Gift, Minus, Plus, Tag, Trash2 } from 'lucide-react'
import { extractErrorMessage, ordersApi } from '../api/client'
import type { DeliveryType, OrderCalculation } from '../api/types'
import { useAuthStore } from '../store/authStore'
import { useCartStore } from '../store/cartStore'

const PICKUP_SLOTS = ['Как можно скорее (10–15 мин)', 'Через 30 минут', 'Через 1 час', 'К 12:00', 'К 18:00']

export function CheckoutPage() {
  const navigate = useNavigate()
  const { user, hydrate } = useAuthStore()
  const { items, updateQuantity, removeItem, clearCart, setActiveOrderId } = useCartStore()

  const [deliveryType, setDeliveryType] = useState<DeliveryType>('pickup')
  const [pickupTime, setPickupTime] = useState(PICKUP_SLOTS[0])
  const [deliveryAddress, setDeliveryAddress] = useState('')
  const [comment, setComment] = useState('')
  const [promoInput, setPromoInput] = useState('')
  const [appliedPromo, setAppliedPromo] = useState<string | null>(null)
  const [bonusToSpend, setBonusToSpend] = useState(0)
  const [calc, setCalc] = useState<OrderCalculation | null>(null)
  const [promoError, setPromoError] = useState<string | null>(null)
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  const cartPayloadItems = items.map((i) => ({
    product_id: i.product.id,
    quantity: i.quantity,
    modifier_ids: i.modifiers.map((m) => m.id),
  }))

  useEffect(() => {
    if (!user || items.length === 0) {
      setCalc(null)
      return
    }
    let cancelled = false
    ordersApi
      .calculate({
        items: cartPayloadItems,
        promo_code: appliedPromo,
        bonus_to_spend: bonusToSpend,
      })
      .then((res) => {
        if (!cancelled) {
          setCalc(res)
          setPromoError(null)
          if (bonusToSpend > res.max_bonus_allowed) {
            setBonusToSpend(res.max_bonus_allowed)
          }
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setPromoError(extractErrorMessage(err))
          if (appliedPromo) setAppliedPromo(null)
        }
      })

    return () => {
      cancelled = true
    }
  }, [items, appliedPromo, bonusToSpend, user])

  const handleApplyPromo = () => {
    setPromoError(null)
    const trimmed = promoInput.trim().toUpperCase()
    setAppliedPromo(trimmed || null)
  }

  const handlePlaceOrder = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!user) {
      navigate('/profile')
      return
    }
    setSubmitError(null)
    setSubmitting(true)
    try {
      const order = await ordersApi.create({
        items: cartPayloadItems,
        promo_code: appliedPromo,
        bonus_to_spend: bonusToSpend,
        delivery_type: deliveryType,
        delivery_address: deliveryType === 'delivery' ? deliveryAddress : null,
        pickup_time: deliveryType === 'pickup' ? pickupTime : null,
        comment: comment.trim() || null,
      })
      clearCart()
      setActiveOrderId(order.id)
      await hydrate()
      navigate('/profile')
    } catch (err) {
      setSubmitError(extractErrorMessage(err))
    } finally {
      setSubmitting(false)
    }
  }

  if (items.length === 0) {
    return (
      <main className="max-w-3xl mx-auto px-4 py-16 text-center space-y-4">
        <h1 className="font-display text-3xl font-bold">Корзина пуста</h1>
        <p className="text-[#1C1917]/65">Добавьте напитки или десерты из меню, чтобы оформить заказ.</p>
        <Link
          to="/"
          className="inline-block px-6 py-3 rounded-2xl bg-[#9A3412] text-white font-semibold hover:bg-[#7C2D12]"
        >
          Вернуться в меню
        </Link>
      </main>
    )
  }

  const localSubtotal = items.reduce((sum, i) => sum + i.unitPrice * i.quantity, 0)

  return (
    <main className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8 pb-24">
      <h1 className="font-display text-3xl font-bold mb-6">Оформление заказа</h1>

      {!user && (
        <div className="mb-6 p-4 rounded-2xl bg-amber-50 border border-amber-200 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
          <div className="text-sm text-amber-900">
            Для оформления заказа, применения промокода и списания бонусов войдите в личный кабинет.
          </div>
          <Link
            to="/profile"
            className="px-4 py-2 rounded-xl bg-[#9A3412] text-white text-sm font-semibold shrink-0"
          >
            Войти / Регистрация
          </Link>
        </div>
      )}

      <form onSubmit={handlePlaceOrder} className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 space-y-6">
          {/* Items */}
          <div className="bg-white rounded-2xl border border-[#EAE2D7] p-5 space-y-3">
            <h2 className="font-semibold text-lg">Состав заказа</h2>
            {items.map((item) => (
              <div
                key={item.key}
                className="flex items-center justify-between gap-3 py-3 border-b last:border-b-0 border-[#F3ECE2]"
              >
                <div className="min-w-0">
                  <div className="font-medium text-sm">{item.product.name}</div>
                  {item.modifiers.length > 0 && (
                    <div className="text-xs text-[#1C1917]/55">
                      {item.modifiers.map((m) => m.name).join(', ')}
                    </div>
                  )}
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <div className="flex items-center gap-2 bg-[#FAF8F5] rounded-xl px-2 py-1 border border-[#EAE2D7]">
                    <button
                      type="button"
                      onClick={() => updateQuantity(item.key, -1)}
                      className="cursor-pointer"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <span className="text-xs font-semibold w-4 text-center">{item.quantity}</span>
                    <button
                      type="button"
                      onClick={() => updateQuantity(item.key, 1)}
                      className="cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <span className="font-semibold text-sm w-16 text-right">
                    {(item.unitPrice * item.quantity).toFixed(0)} ₽
                  </span>
                  <button
                    type="button"
                    onClick={() => removeItem(item.key)}
                    className="text-[#1C1917]/40 hover:text-red-600 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>

          {/* Delivery / Pickup */}
          <div className="bg-white rounded-2xl border border-[#EAE2D7] p-5 space-y-4">
            <h2 className="font-semibold text-lg">Способ получения</h2>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setDeliveryType('pickup')}
                className={`py-3 rounded-xl font-medium text-sm border transition-colors cursor-pointer ${
                  deliveryType === 'pickup'
                    ? 'bg-[#9A3412] text-white border-[#9A3412]'
                    : 'bg-[#FAF8F5] text-[#1C1917] border-[#E5DDD2]'
                }`}
              >
                Самовывоз
              </button>
              <button
                type="button"
                onClick={() => setDeliveryType('delivery')}
                className={`py-3 rounded-xl font-medium text-sm border transition-colors cursor-pointer ${
                  deliveryType === 'delivery'
                    ? 'bg-[#9A3412] text-white border-[#9A3412]'
                    : 'bg-[#FAF8F5] text-[#1C1917] border-[#E5DDD2]'
                }`}
              >
                Доставка курьером
              </button>
            </div>

            {deliveryType === 'pickup' ? (
              <div>
                <label className="block text-xs font-medium text-[#1C1917]/70 mb-1.5">
                  Время готовности
                </label>
                <select
                  value={pickupTime}
                  onChange={(e) => setPickupTime(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#E5DDD2] bg-[#FAF8F5] text-sm"
                >
                  {PICKUP_SLOTS.map((slot) => (
                    <option key={slot} value={slot}>
                      {slot}
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <div>
                <label className="block text-xs font-medium text-[#1C1917]/70 mb-1.5">
                  Адрес доставки
                </label>
                <input
                  type="text"
                  required
                  value={deliveryAddress}
                  onChange={(e) => setDeliveryAddress(e.target.value)}
                  placeholder="ул. Покровка, 20, кв. 14, подъезд 2"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#E5DDD2] bg-[#FAF8F5] text-sm"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-[#1C1917]/70 mb-1.5">
                Комментарий бариста
              </label>
              <textarea
                rows={2}
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder="Погорячее, без корицы..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#E5DDD2] bg-[#FAF8F5] text-sm"
              />
            </div>
          </div>
        </div>

        {/* Summary, Promo & Bonuses */}
        <div className="lg:col-span-5 space-y-5">
          <div className="bg-white rounded-2xl border border-[#EAE2D7] p-5 space-y-4">
            <h2 className="font-semibold text-lg">Промокод и бонусы</h2>

            <div>
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <Tag className="w-4 h-4 text-[#1C1917]/40 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={promoInput}
                    onChange={(e) => setPromoInput(e.target.value)}
                    placeholder="Промокод (напр. COFFEE15)"
                    className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-[#E5DDD2] bg-[#FAF8F5] text-sm uppercase"
                  />
                </div>
                <button
                  type="button"
                  disabled={!user}
                  onClick={handleApplyPromo}
                  className="px-4 py-2.5 rounded-xl bg-[#1C1917] text-white text-sm font-medium hover:bg-[#9A3412] disabled:opacity-40 cursor-pointer"
                >
                  Применить
                </button>
              </div>
              {promoError && <p className="mt-1.5 text-xs text-red-600">{promoError}</p>}
              {calc?.promo_code_applied && (
                <p className="mt-1.5 text-xs text-emerald-700 font-medium">
                  Промокод {calc.promo_code_applied} применён (−{Number(calc.discount_amount).toFixed(0)} ₽)
                </p>
              )}
            </div>

            {user && calc && calc.max_bonus_allowed > 0 && (
              <div className="pt-3 border-t border-[#F3ECE2] space-y-2">
                <div className="flex items-center justify-between text-sm">
                  <span className="flex items-center gap-1.5 font-medium">
                    <Gift className="w-4 h-4 text-[#9A3412]" />
                    Списать бонусы (баланс: {user.bonus_balance})
                  </span>
                  <span className="font-bold text-[#9A3412]">{bonusToSpend} ₽</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={calc.max_bonus_allowed}
                  value={bonusToSpend}
                  onChange={(e) => setBonusToSpend(Number(e.target.value))}
                  className="w-full accent-[#9A3412]"
                />
                <div className="flex justify-between text-xs text-[#1C1917]/50">
                  <span>0 ₽</span>
                  <span>До 30% чека: макс. {calc.max_bonus_allowed} ₽</span>
                </div>
              </div>
            )}

            <div className="pt-4 border-t border-[#EAE2D7] space-y-2 text-sm">
              <div className="flex justify-between text-[#1C1917]/70">
                <span>Товары</span>
                <span>{calc ? Number(calc.subtotal).toFixed(0) : localSubtotal.toFixed(0)} ₽</span>
              </div>
              {calc && Number(calc.discount_amount) > 0 && (
                <div className="flex justify-between text-emerald-700">
                  <span>Скидка по промокоду</span>
                  <span>−{Number(calc.discount_amount).toFixed(0)} ₽</span>
                </div>
              )}
              {calc && Number(calc.bonus_spent) > 0 && (
                <div className="flex justify-between text-[#9A3412]">
                  <span>Оплата бонусами</span>
                  <span>−{Number(calc.bonus_spent).toFixed(0)} ₽</span>
                </div>
              )}
              <div className="flex justify-between text-lg font-bold pt-2 border-t border-[#F3ECE2]">
                <span>К оплате</span>
                <span>{calc ? Number(calc.total_amount).toFixed(0) : localSubtotal.toFixed(0)} ₽</span>
              </div>
              {calc && (
                <div className="text-xs text-[#1C1917]/55">
                  Начислим кэшбэк 5% после выдачи: +{calc.estimated_cashback} бонусов
                </div>
              )}
            </div>

            {submitError && (
              <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs">
                {submitError}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting || !user}
              className="w-full py-3.5 rounded-2xl bg-[#9A3412] text-white font-semibold hover:bg-[#7C2D12] disabled:opacity-50 transition-colors cursor-pointer"
            >
              {submitting ? 'Создаём заказ...' : 'Подтвердить заказ'}
            </button>
          </div>
        </div>
      </form>
    </main>
  )
}
