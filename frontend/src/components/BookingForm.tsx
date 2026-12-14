import { useState } from 'react'
import { CheckCircle2, Users } from 'lucide-react'
import { bookingsApi, extractErrorMessage } from '../api/client'
import type { Booking } from '../api/types'
import { useAuthStore } from '../store/authStore'

const PREFERENCES = ['У окна', 'Тихая зона', 'С розеткой для ноутбука', 'Уютный диван']

export function BookingForm() {
  const { user } = useAuthStore()
  const todayStr = new Date().toISOString().split('T')[0]

  const [guestName, setGuestName] = useState(user?.name || '')
  const [guestPhone, setGuestPhone] = useState(user?.phone || '')
  const [date, setDate] = useState(todayStr)
  const [time, setTime] = useState('18:00')
  const [guestsCount, setGuestsCount] = useState(2)
  const [preference, setPreference] = useState('У окна')
  const [comment, setComment] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [confirmed, setConfirmed] = useState<Booking | null>(null)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    setSubmitting(true)
    try {
      const bookingDatetime = `${date}T${time}:00Z`
      const fullComment = [preference, comment.trim()].filter(Boolean).join(' • ')
      const booking = await bookingsApi.create({
        guest_name: guestName,
        guest_phone: guestPhone,
        guests_count: guestsCount,
        booking_datetime: bookingDatetime,
        comment: fullComment || undefined,
      })
      setConfirmed(booking)
    } catch (err) {
      setError(extractErrorMessage(err))
    } finally {
      setSubmitting(false)
    }
  }

  if (confirmed) {
    return (
      <div className="bg-white rounded-2xl border border-[#EAE2D7] p-8 text-center space-y-4">
        <div className="w-14 h-14 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center mx-auto">
          <CheckCircle2 className="w-8 h-8" />
        </div>
        <h3 className="font-display text-2xl font-bold">Заявка на бронь принята!</h3>
        <p className="text-sm text-[#1C1917]/70">
          Бронь #{confirmed.id} на имя <strong>{confirmed.guest_name}</strong> ({confirmed.guests_count}{' '}
          гост.) успешно зарегистрирована.
        </p>
        <div className="inline-block px-4 py-2 rounded-xl bg-[#FAF8F5] text-sm font-medium">
          {date} в {time} • {confirmed.comment || 'Без пожеланий'}
        </div>
        <div>
          <button
            type="button"
            onClick={() => setConfirmed(null)}
            className="mt-2 px-5 py-2.5 rounded-xl bg-[#9A3412] text-white text-sm font-medium hover:bg-[#7C2D12] cursor-pointer"
          >
            Забронировать ещё столик
          </button>
        </div>
      </div>
    )
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="bg-white rounded-2xl border border-[#EAE2D7] p-6 space-y-5 shadow-xs"
    >
      <h2 className="font-display text-2xl font-bold text-[#1C1917]">Бронирование столика</h2>

      {error && (
        <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label className="block text-xs font-medium text-[#1C1917]/70 mb-1.5">Ваше имя</label>
          <input
            type="text"
            required
            value={guestName}
            onChange={(e) => setGuestName(e.target.value)}
            placeholder="Алексей"
            className="w-full px-3.5 py-2.5 rounded-xl border border-[#E5DDD2] bg-[#FAF8F5] focus:outline-none focus:border-[#9A3412]"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-[#1C1917]/70 mb-1.5">Телефон</label>
          <input
            type="tel"
            required
            value={guestPhone}
            onChange={(e) => setGuestPhone(e.target.value)}
            placeholder="+7 999 123-45-67"
            className="w-full px-3.5 py-2.5 rounded-xl border border-[#E5DDD2] bg-[#FAF8F5] focus:outline-none focus:border-[#9A3412]"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div>
          <label className="block text-xs font-medium text-[#1C1917]/70 mb-1.5">Дата</label>
          <input
            type="date"
            required
            min={todayStr}
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-xl border border-[#E5DDD2] bg-[#FAF8F5] focus:outline-none focus:border-[#9A3412]"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-[#1C1917]/70 mb-1.5">
            Время (08:00–21:30)
          </label>
          <input
            type="time"
            required
            min="08:00"
            max="21:30"
            value={time}
            onChange={(e) => setTime(e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-xl border border-[#E5DDD2] bg-[#FAF8F5] focus:outline-none focus:border-[#9A3412]"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-[#1C1917]/70 mb-1.5">Гостей</label>
          <div className="flex items-center gap-2 px-3 py-2 rounded-xl border border-[#E5DDD2] bg-[#FAF8F5]">
            <Users className="w-4 h-4 text-[#9A3412]" />
            <input
              type="number"
              min={1}
              max={20}
              value={guestsCount}
              onChange={(e) => setGuestsCount(Number(e.target.value))}
              className="w-full bg-transparent focus:outline-none font-medium"
            />
          </div>
        </div>
      </div>

      <div>
        <label className="block text-xs font-medium text-[#1C1917]/70 mb-2">Пожелания по зоне</label>
        <div className="flex flex-wrap gap-2">
          {PREFERENCES.map((pref) => (
            <button
              key={pref}
              type="button"
              onClick={() => setPreference(pref)}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-medium border transition-colors cursor-pointer ${
                preference === pref
                  ? 'bg-[#9A3412] text-white border-[#9A3412]'
                  : 'bg-[#FAF8F5] text-[#1C1917] border-[#E5DDD2] hover:border-[#9A3412]'
              }`}
            >
              {pref}
            </button>
          ))}
        </div>
      </div>

      <div>
        <label className="block text-xs font-medium text-[#1C1917]/70 mb-1.5">
          Дополнительный комментарий
        </label>
        <textarea
          rows={2}
          value={comment}
          onChange={(e) => setComment(e.target.value)}
          placeholder="Детский стульчик, день рождения..."
          className="w-full px-3.5 py-2.5 rounded-xl border border-[#E5DDD2] bg-[#FAF8F5] focus:outline-none focus:border-[#9A3412]"
        />
      </div>

      <button
        type="submit"
        disabled={submitting}
        className="w-full py-3.5 rounded-2xl bg-[#9A3412] text-white font-semibold hover:bg-[#7C2D12] disabled:opacity-60 transition-colors cursor-pointer"
      >
        {submitting ? 'Отправляем заявку...' : 'Забронировать столик'}
      </button>
    </form>
  )
}
