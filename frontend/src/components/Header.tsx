import { CalendarDays, Coffee, MapPin, ShieldCheck, ShoppingBag, User } from 'lucide-react'
import { Link, useLocation } from 'react-router-dom'
import type { SiteSettings } from '../api/types'
import { useAuthStore } from '../store/authStore'
import { useCartStore } from '../store/cartStore'

interface HeaderProps {
  settings?: SiteSettings
}

export function Header({ settings }: HeaderProps) {
  const location = useLocation()
  const { user } = useAuthStore()
  const { openDrawer, totalCount, subtotal } = useCartStore()
  const count = totalCount()
  const total = subtotal()

  const cafeName = settings?.cafe_name || 'BrewFlow Cafe'
  const address = settings?.address || 'ул. Покровка, 18, Москва'
  const workingHours = settings?.working_hours || 'Ежедневно 08:00 — 22:00'
  const promoText = settings?.promo_banner_text

  const navLinkClass = (path: string) =>
    `px-3.5 py-2 rounded-xl text-sm font-medium transition-colors flex items-center gap-1.5 ${
      location.pathname === path
        ? 'bg-[#9A3412] text-white'
        : 'text-[#1C1917]/80 hover:bg-[#F0EAE1] hover:text-[#1C1917]'
    }`

  return (
    <header className="sticky top-0 z-40 bg-[#FAF8F5]/95 backdrop-blur border-b border-[#E7E0D6]">
      {promoText && (
        <div className="bg-[#9A3412] text-white text-xs sm:text-sm py-1.5 px-4 text-center font-medium">
          {promoText}
        </div>
      )}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3 flex items-center justify-between gap-4">
        <div className="flex items-center gap-4 min-w-0">
          <Link to="/" className="flex items-center gap-2.5 shrink-0">
            <div className="w-10 h-10 rounded-2xl bg-[#9A3412] text-white flex items-center justify-center shadow-sm">
              <Coffee className="w-5 h-5" />
            </div>
            <div>
              <div className="font-display font-bold text-lg leading-tight text-[#1C1917]">
                {cafeName}
              </div>
              <div className="hidden sm:flex items-center gap-2 text-xs text-[#1C1917]/60">
                <span className="inline-flex items-center gap-1">
                  <MapPin className="w-3 h-3" />
                  {address}
                </span>
                <span>•</span>
                <span>{workingHours}</span>
              </div>
            </div>
          </Link>
        </div>

        <nav className="hidden md:flex items-center gap-1">
          <Link to="/" className={navLinkClass('/')}>
            Меню
          </Link>
          <Link to="/booking" className={navLinkClass('/booking')}>
            <CalendarDays className="w-4 h-4" />
            Бронирование
          </Link>
          <Link to="/profile" className={navLinkClass('/profile')}>
            <User className="w-4 h-4" />
            {user ? `${user.name.split(' ')[0]} (${user.bonus_balance} Б)` : 'Войти'}
          </Link>
          <Link to="/admin" className={navLinkClass('/admin')}>
            <ShieldCheck className="w-4 h-4" />
            Панель бариста
          </Link>
        </nav>

        <div className="flex items-center gap-2">
          <Link
            to="/booking"
            className="md:hidden p-2.5 rounded-xl bg-[#F0EAE1] text-[#1C1917]"
            aria-label="Бронирование"
          >
            <CalendarDays className="w-5 h-5" />
          </Link>
          <Link
            to="/profile"
            className="md:hidden p-2.5 rounded-xl bg-[#F0EAE1] text-[#1C1917]"
            aria-label="Личный кабинет"
          >
            <User className="w-5 h-5" />
          </Link>
          <Link
            to="/admin"
            className="md:hidden p-2.5 rounded-xl bg-[#F0EAE1] text-[#1C1917]"
            aria-label="Панель бариста"
          >
            <ShieldCheck className="w-5 h-5" />
          </Link>

          <button
            type="button"
            onClick={openDrawer}
            className="hidden sm:inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-[#1C1917] text-white text-sm font-medium hover:bg-[#9A3412] transition-colors cursor-pointer"
          >
            <ShoppingBag className="w-4 h-4" />
            <span>Корзина</span>
            {count > 0 && (
              <span className="bg-white/20 px-2 py-0.5 rounded-full text-xs font-semibold">
                {count} • {total} ₽
              </span>
            )}
          </button>
        </div>
      </div>
    </header>
  )
}
