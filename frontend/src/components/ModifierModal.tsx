import { useEffect, useMemo, useState } from 'react'
import { X } from 'lucide-react'
import type { Modifier, Product } from '../api/types'

interface ModifierModalProps {
  product: Product | null
  onClose: () => void
  onConfirm: (product: Product, selectedModifiers: Modifier[]) => void
}

export function ModifierModal({ product, onClose, onConfirm }: ModifierModalProps) {
  const [selectedByGroup, setSelectedByGroup] = useState<Record<string, number[]>>({})

  const groups = useMemo(() => {
    if (!product) return []
    const map = new Map<string, { name: string; isRequired: boolean; items: Modifier[] }>()
    for (const mod of product.modifiers) {
      const existing = map.get(mod.group_name)
      if (existing) {
        existing.items.push(mod)
        if (mod.is_required) existing.isRequired = true
      } else {
        map.set(mod.group_name, {
          name: mod.group_name,
          isRequired: mod.is_required,
          items: [mod],
        })
      }
    }
    return Array.from(map.values())
  }, [product])

  useEffect(() => {
    if (!product) return
    const defaults: Record<string, number[]> = {}
    for (const group of groups) {
      if (group.isRequired && group.items.length > 0) {
        defaults[group.name] = [group.items[0].id]
      } else {
        defaults[group.name] = []
      }
    }
    setSelectedByGroup(defaults)
  }, [product, groups])

  if (!product) return null

  const selectedModifiers: Modifier[] = product.modifiers.filter((m) =>
    (selectedByGroup[m.group_name] || []).includes(m.id),
  )

  const totalPrice =
    Number(product.base_price) +
    selectedModifiers.reduce((sum, m) => sum + Number(m.price_delta), 0)

  const toggleModifier = (groupName: string, isRequired: boolean, modId: number) => {
    setSelectedByGroup((prev) => {
      const current = prev[groupName] || []
      if (isRequired) {
        return { ...prev, [groupName]: [modId] }
      }
      if (current.includes(modId)) {
        return { ...prev, [groupName]: current.filter((id) => id !== modId) }
      }
      return { ...prev, [groupName]: [...current, modId] }
    })
  }

  return (
    <div className="fixed inset-0 z-50 bg-[#1C1917]/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="bg-[#FAF8F5] w-full sm:max-w-lg rounded-t-3xl sm:rounded-2xl shadow-2xl overflow-hidden max-h-[90vh] flex flex-col">
        <div className="relative h-48 bg-[#F0EAE1] shrink-0">
          {product.image_url && (
            <img
              src={product.image_url}
              alt={product.name}
              className="w-full h-full object-cover"
            />
          )}
          <button
            type="button"
            onClick={onClose}
            className="absolute top-3 right-3 w-9 h-9 rounded-full bg-white/90 text-[#1C1917] flex items-center justify-center shadow hover:bg-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto flex-1 space-y-5">
          <div>
            <h3 className="font-display text-2xl font-bold text-[#1C1917]">{product.name}</h3>
            <p className="mt-1 text-sm text-[#1C1917]/70">{product.description}</p>
            <div className="mt-2 text-xs text-[#1C1917]/50">
              {product.weight_grams} г/мл • {product.calories} ккал
            </div>
          </div>

          {groups.map((group) => (
            <div key={group.name}>
              <div className="flex items-center justify-between mb-2">
                <h4 className="text-sm font-semibold text-[#1C1917]">{group.name}</h4>
                <span className="text-xs text-[#1C1917]/50">
                  {group.isRequired ? 'Обязательно' : 'По желанию'}
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {group.items.map((mod) => {
                  const active = (selectedByGroup[group.name] || []).includes(mod.id)
                  const delta = Number(mod.price_delta)
                  return (
                    <button
                      key={mod.id}
                      type="button"
                      onClick={() => toggleModifier(group.name, group.isRequired, mod.id)}
                      className={`flex items-center justify-between px-3.5 py-2.5 rounded-xl border text-sm transition-all cursor-pointer ${
                        active
                          ? 'border-[#9A3412] bg-[#9A3412]/10 text-[#9A3412] font-medium'
                          : 'border-[#E5DDD2] bg-white text-[#1C1917] hover:border-[#9A3412]/50'
                      }`}
                    >
                      <span>{mod.name}</span>
                      <span className="text-xs opacity-80">
                        {delta > 0 ? `+${delta.toFixed(0)} ₽` : '0 ₽'}
                      </span>
                    </button>
                  )
                })}
              </div>
            </div>
          ))}
        </div>

        <div className="p-4 bg-white border-t border-[#EAE2D7] flex items-center justify-between gap-3">
          <div>
            <div className="text-xs text-[#1C1917]/55">Итого за позицию</div>
            <div className="text-xl font-bold text-[#1C1917]">{totalPrice.toFixed(0)} ₽</div>
          </div>
          <button
            type="button"
            onClick={() => {
              onConfirm(product, selectedModifiers)
              onClose()
            }}
            className="px-6 py-3 rounded-2xl bg-[#9A3412] text-white font-semibold hover:bg-[#7C2D12] transition-colors cursor-pointer"
          >
            Добавить в корзину
          </button>
        </div>
      </div>
    </div>
  )
}
