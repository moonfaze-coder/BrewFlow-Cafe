import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Search } from 'lucide-react'
import { menuApi } from '../api/client'
import type { Modifier, Product, SiteSettings } from '../api/types'
import { ModifierModal } from '../components/ModifierModal'
import { ProductCard } from '../components/ProductCard'
import { useCartStore } from '../store/cartStore'

interface MenuPageProps {
  settings?: SiteSettings
}

export function MenuPage({ settings }: MenuPageProps) {
  const [search, setSearch] = useState('')
  const [activeCategory, setActiveCategory] = useState<string>('all')
  const [modalProduct, setModalProduct] = useState<Product | null>(null)
  const addItem = useCartStore((s) => s.addItem)

  const { data: categories = [], isLoading } = useQuery({
    queryKey: ['menu'],
    queryFn: menuApi.getMenu,
  })

  const filteredCategories = useMemo(() => {
    const q = search.trim().toLowerCase()
    return categories
      .filter((cat) => activeCategory === 'all' || cat.slug === activeCategory)
      .map((cat) => ({
        ...cat,
        products: cat.products.filter(
          (p) =>
            !q ||
            p.name.toLowerCase().includes(q) ||
            p.description.toLowerCase().includes(q),
        ),
      }))
      .filter((cat) => cat.products.length > 0)
  }, [categories, activeCategory, search])

  const handleSelectProduct = (product: Product) => {
    if (product.modifiers && product.modifiers.length > 0) {
      setModalProduct(product)
    } else {
      addItem(product, [])
    }
  }

  const handleConfirmModifiers = (product: Product, modifiers: Modifier[]) => {
    addItem(product, modifiers)
  }

  const heroTitle =
    settings?.hero_title || 'Спешелти-кофе и свежая выпечка к вашему ритму'
  const heroBanner =
    settings?.hero_banner_url ||
    'https://images.unsplash.com/photo-1495474472287-4d71bcdd2085?auto=format&fit=crop&w=1400&q=80'

  return (
    <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pb-24">
      {/* Hero Banner */}
      <section className="mt-6 relative rounded-2xl overflow-hidden bg-[#1C1917] text-white min-h-[220px] sm:min-h-[280px] flex items-end shadow-sm">
        <img
          src={heroBanner}
          alt="BrewFlow Cafe"
          className="absolute inset-0 w-full h-full object-cover opacity-55"
        />
        <div className="relative z-10 p-6 sm:p-10 max-w-2xl">
          <span className="inline-block px-3 py-1 rounded-full bg-white/15 backdrop-blur text-xs font-medium tracking-wide uppercase mb-3">
            {settings?.working_hours || 'Ежедневно 08:00 — 22:00'}
          </span>
          <h1 className="font-display text-3xl sm:text-4xl lg:text-5xl font-bold leading-tight">
            {heroTitle}
          </h1>
        </div>
      </section>

      {/* Sticky Category Bar + Search */}
      <section className="sticky top-[73px] z-30 bg-[#FAF8F5]/95 backdrop-blur py-4 mt-4 border-b border-[#EAE2D7] flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-center gap-2 overflow-x-auto pb-1 md:pb-0 no-scrollbar">
          <button
            type="button"
            onClick={() => setActiveCategory('all')}
            className={`px-4 py-2 rounded-2xl text-sm font-medium whitespace-nowrap transition-colors cursor-pointer ${
              activeCategory === 'all'
                ? 'bg-[#1C1917] text-white'
                : 'bg-white text-[#1C1917] border border-[#E5DDD2] hover:border-[#9A3412]'
            }`}
          >
            Все позиции
          </button>
          {categories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setActiveCategory(cat.slug)}
              className={`px-4 py-2 rounded-2xl text-sm font-medium whitespace-nowrap transition-colors cursor-pointer ${
                activeCategory === cat.slug
                  ? 'bg-[#9A3412] text-white'
                  : 'bg-white text-[#1C1917] border border-[#E5DDD2] hover:border-[#9A3412]'
              }`}
            >
              {cat.name}
            </button>
          ))}
        </div>

        <div className="relative w-full md:w-72 shrink-0">
          <Search className="w-4 h-4 text-[#1C1917]/45 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Поиск по меню..."
            className="w-full pl-10 pr-4 py-2 rounded-2xl bg-white border border-[#E5DDD2] text-sm focus:outline-none focus:border-[#9A3412]"
          />
        </div>
      </section>

      {/* Menu Grid */}
      {isLoading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5 mt-8">
          {Array.from({ length: 8 }).map((_, idx) => (
            <div
              key={idx}
              className="h-80 rounded-2xl bg-[#F0EAE1] animate-pulse"
            />
          ))}
        </div>
      ) : filteredCategories.length === 0 ? (
        <div className="text-center py-20 text-[#1C1917]/60">
          По вашему запросу ничего не найдено.
        </div>
      ) : (
        <div className="space-y-10 mt-8">
          {filteredCategories.map((cat) => (
            <section key={cat.id}>
              <h2 className="font-display text-2xl font-bold text-[#1C1917] mb-4">
                {cat.name}
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
                {cat.products.map((product) => (
                  <ProductCard
                    key={product.id}
                    product={product}
                    onSelect={handleSelectProduct}
                  />
                ))}
              </div>
            </section>
          ))}
        </div>
      )}

      <ModifierModal
        product={modalProduct}
        onClose={() => setModalProduct(null)}
        onConfirm={handleConfirmModifiers}
      />
    </main>
  )
}
