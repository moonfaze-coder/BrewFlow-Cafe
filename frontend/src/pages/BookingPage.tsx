import { Clock, MapPin, Phone } from 'lucide-react'
import type { SiteSettings } from '../api/types'
import { BookingForm } from '../components/BookingForm'

interface BookingPageProps {
  settings?: SiteSettings
}

export function BookingPage({ settings }: BookingPageProps) {
  const address = settings?.address || 'ул. Покровка, 18, Москва'
  const workingHours = settings?.working_hours || 'Ежедневно 08:00 — 22:00'
  const phone = settings?.phone || '+7 (495) 123-45-67'

  return (
    <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 pb-24">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-7">
          <BookingForm />
        </div>

        <div className="lg:col-span-5 space-y-5">
          <div className="bg-white rounded-2xl border border-[#EAE2D7] p-6 space-y-4 shadow-xs">
            <h3 className="font-display text-xl font-bold">Как нас найти</h3>
            <div className="space-y-3 text-sm text-[#1C1917]/80">
              <div className="flex items-start gap-3">
                <MapPin className="w-5 h-5 text-[#9A3412] shrink-0 mt-0.5" />
                <span>{address}</span>
              </div>
              <div className="flex items-start gap-3">
                <Clock className="w-5 h-5 text-[#9A3412] shrink-0 mt-0.5" />
                <span>{workingHours}</span>
              </div>
              <div className="flex items-start gap-3">
                <Phone className="w-5 h-5 text-[#9A3412] shrink-0 mt-0.5" />
                <span>{phone}</span>
              </div>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-[#EAE2D7] overflow-hidden shadow-xs">
            <iframe
              title="Карта расположения BrewFlow Cafe"
              src="https://www.openstreetmap.org/export/embed.html?bbox=37.6380%2C55.7550%2C37.6560%2C55.7640&layer=mapnik&marker=55.7595%2C37.6470"
              className="w-full h-72 border-0"
              loading="lazy"
            />
          </div>
        </div>
      </div>
    </main>
  )
}
