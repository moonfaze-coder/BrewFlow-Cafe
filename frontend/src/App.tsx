import { useEffect } from 'react'
import { useQuery } from '@tanstack/react-query'
import { BrowserRouter, Route, Routes } from 'react-router-dom'
import { menuApi } from './api/client'
import { CartDrawer } from './components/CartDrawer'
import { Header } from './components/Header'
import { AdminPanelPage } from './pages/AdminPanelPage'
import { BookingPage } from './pages/BookingPage'
import { CheckoutPage } from './pages/CheckoutPage'
import { MenuPage } from './pages/MenuPage'
import { ProfilePage } from './pages/ProfilePage'
import { useAuthStore } from './store/authStore'

export function App() {
  const hydrate = useAuthStore((s) => s.hydrate)
  const { data: settings } = useQuery({
    queryKey: ['settings'],
    queryFn: menuApi.getSettings,
  })

  useEffect(() => {
    hydrate()
  }, [hydrate])

  useEffect(() => {
    if (settings?.cafe_name) {
      document.title = `${settings.cafe_name} — Спешелти-кофейня`
    }
  }, [settings?.cafe_name])

  return (
    <BrowserRouter>
      <div className="min-h-screen bg-[#FAF8F5] text-[#1C1917]">
        <Header settings={settings} />
        <Routes>
          <Route path="/" element={<MenuPage settings={settings} />} />
          <Route path="/booking" element={<BookingPage settings={settings} />} />
          <Route path="/checkout" element={<CheckoutPage />} />
          <Route path="/profile" element={<ProfilePage />} />
          <Route path="/admin" element={<AdminPanelPage />} />
        </Routes>
        <CartDrawer />
      </div>
    </BrowserRouter>
  )
}

export default App
