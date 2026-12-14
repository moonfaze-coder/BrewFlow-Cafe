import { ArrowRight, Minus, Plus, ShoppingBag, Trash2, X } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { useCartStore } from '../store/cartStore'

export function CartDrawer() {
  const navigate = useNavigate()
  const { items, isDrawerOpen, closeDrawer, updateQuantity, removeItem, subtotal, totalCount } =
    useCartStore()

  const total = subtotal()
  const count = totalCount()

  return (
    <>
      {/* Mobile sticky bottom cart bar */}
      {count > 0 && !isDrawerOpen && (
        <div className="sm:hidden fixed bottom-4 left-4 right-4 z-40">
          <button
            type="button"
            onClick={() => navigate('/checkout')}
            className="w-full py-3.5 px-5 rounded-2xl bg-[#9A3412] text-white shadow-xl flex items-center justify-between font-semibold"
          >
            <span className="flex items-center gap-2">
              <ShoppingBag className="w-5 h-5" />
              Корзина ({count})
            </span>
            <span>{total.toFixed(0)} ₽ →</span>
          </button>
        </div>
      )}

      {/* Desktop & Mobile slide-over Drawer */}
      {isDrawerOpen && (
        <div className="fixed inset-0 z-50 flex justify-end bg-[#1C1917]/45 backdrop-blur-xs">
          <div className="w-full max-w-md bg-[#FAF8F5] h-full shadow-2xl flex flex-col">
            <div className="px-5 py-4 bg-white border-b border-[#EAE2D7] flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ShoppingBag className="w-5 h-5 text-[#9A3412]" />
                <h2 className="font-display text-xl font-bold">Ваш заказ</h2>
              </div>
              <button
                type="button"
                onClick={closeDrawer}
                className="p-2 rounded-xl hover:bg-[#F0EAE1] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-3">
              {items.length === 0 ? (
                <div className="text-center py-16 text-[#1C1917]/55">
                  <ShoppingBag className="w-12 h-12 mx-auto mb-3 opacity-30" />
                  <p className="font-medium">Корзина пока пуста</p>
                  <p className="text-sm mt-1">Выберите напитки и блюда из меню</p>
                </div>
              ) : (
                items.map((item) => (
                  <div
                    key={item.key}
                    className="bg-white rounded-2xl p-3.5 border border-[#EAE2D7] flex gap-3"
                  >
                    {item.product.image_url && (
                      <img
                        src={item.product.image_url}
                        alt={item.product.name}
                        className="w-16 h-16 rounded-xl object-cover shrink-0"
                      />
                    )}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-start justify-between gap-2">
                        <h4 className="font-semibold text-sm text-[#1C1917] truncate">
                          {item.product.name}
                        </h4>
                        <button
                          type="button"
                          onClick={() => removeItem(item.key)}
                          className="text-[#1C1917]/40 hover:text-red-600 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                      {item.modifiers.length > 0 && (
                        <p className="text-xs text-[#1C1917]/55 mt-0.5 line-clamp-2">
                          {item.modifiers.map((m) => m.name).join(', ')}
                        </p>
                      )}
                      <div className="mt-2.5 flex items-center justify-between">
                        <span className="font-bold text-sm">
                          {(item.unitPrice * item.quantity).toFixed(0)} ₽
                        </span>
                        <div className="flex items-center gap-2 bg-[#FAF8F5] rounded-xl px-2 py-1 border border-[#EAE2D7]">
                          <button
                            type="button"
                            onClick={() => updateQuantity(item.key, -1)}
                            className="p-0.5 hover:text-[#9A3412] cursor-pointer"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <span className="text-xs font-semibold w-5 text-center">
                            {item.quantity}
                          </span>
                          <button
                            type="button"
                            onClick={() => updateQuantity(item.key, 1)}
                            className="p-0.5 hover:text-[#9A3412] cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>

            {items.length > 0 && (
              <div className="p-5 bg-white border-t border-[#EAE2D7] space-y-3">
                <div className="flex items-center justify-between text-base">
                  <span className="text-[#1C1917]/70">Сумма заказа</span>
                  <span className="font-bold text-xl">{total.toFixed(0)} ₽</span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    closeDrawer()
                    navigate('/checkout')
                  }}
                  className="w-full py-3.5 rounded-2xl bg-[#9A3412] text-white font-semibold hover:bg-[#7C2D12] transition-colors flex items-center justify-center gap-2 cursor-pointer"
                >
                  <span>Оформить заказ</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  )
}
