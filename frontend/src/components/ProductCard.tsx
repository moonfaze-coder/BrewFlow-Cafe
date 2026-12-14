import { Plus } from 'lucide-react'
import type { Product } from '../api/types'

interface ProductCardProps {
  product: Product
  onSelect: (product: Product) => void
}

export function ProductCard({ product, onSelect }: ProductCardProps) {
  const unavailable = !product.is_available

  return (
    <article
      className={`group bg-white rounded-2xl border border-[#EAE2D7] overflow-hidden shadow-xs hover:shadow-md transition-all flex flex-col ${
        unavailable ? 'opacity-55 grayscale-[30%]' : ''
      }`}
    >
      <div className="relative aspect-[4/3] bg-[#F0EAE1] overflow-hidden">
        {product.image_url ? (
          <img
            src={product.image_url}
            alt={product.name}
            loading="lazy"
            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center text-[#9A3412]/40 text-sm">
            BrewFlow
          </div>
        )}

        {unavailable && (
          <div className="absolute inset-0 bg-[#1C1917]/45 flex items-center justify-center">
            <span className="px-3.5 py-1.5 rounded-full bg-white text-[#1C1917] text-xs font-semibold uppercase tracking-wider shadow">
              Закончилось
            </span>
          </div>
        )}
      </div>

      <div className="p-4 flex flex-col flex-1">
        <div className="flex items-start justify-between gap-2">
          <h3 className="font-semibold text-base text-[#1C1917] leading-snug">{product.name}</h3>
        </div>

        <p className="mt-1.5 text-xs text-[#1C1917]/65 line-clamp-2 flex-1">
          {product.description}
        </p>

        <div className="mt-3 flex items-center gap-2 text-xs text-[#1C1917]/50">
          <span>{product.weight_grams} г/мл</span>
          <span>•</span>
          <span>{product.calories} ккал</span>
        </div>

        <div className="mt-4 flex items-center justify-between gap-2 pt-3 border-t border-[#F3ECE2]">
          <span className="text-lg font-bold text-[#1C1917]">
            {Number(product.base_price).toFixed(0)} ₽
          </span>
          <button
            type="button"
            disabled={unavailable}
            onClick={() => onSelect(product)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#9A3412] text-white text-sm font-medium hover:bg-[#7C2D12] disabled:bg-[#D6CFC5] disabled:cursor-not-allowed transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>{unavailable ? 'Нет' : 'Выбрать'}</span>
          </button>
        </div>
      </div>
    </article>
  )
}
