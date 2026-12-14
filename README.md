# BrewFlow Cafe — Платформа онлайн-заказов и бронирования для кофейни

Полноценный коммерческий веб-сайт спешелти-кофейни с асинхронным Backend (FastAPI + SQLAlchemy 2.0 + PostgreSQL 16 + Redis 7), современным Frontend (React 19 + TypeScript + Tailwind CSS + Zustand + TanStack Query + Recharts), WebSocket-трекингом заказов, бонусной программой, бронированием столиков и No-Code CMS.

## Архитектура

```text
BrewFlow Cafe/
├── .env.example          # Шаблон переменных окружения
├── docker-compose.yml    # 5 сервисов: postgres, redis, backend, frontend, caddy
├── infra/Caddyfile       # Reverse proxy (/api/*, /ws/* -> backend, остальное -> frontend)
├── backend/
│   ├── pyproject.toml    # uv, ruff, pytest-asyncio
│   ├── uv.lock           # Зафиксированные зависимости Python
│   ├── alembic/          # Async-миграции PostgreSQL
│   ├── app/
│   │   ├── main.py       # FastAPI, lifespan, CORS, /health, /metrics
│   │   ├── seed.py       # Идемпотентный сидер (4 категории, 12 блюд, COFFEE15, демо-аккаунты)
│   │   ├── core/         # config, database, redis, security (JWT + bcrypt)
│   │   ├── models/       # SQLAlchemy 2.0 ORM модели
│   │   ├── schemas/      # Pydantic v2 схемы валидации
│   │   ├── repositories/ # Repository Pattern
│   │   ├── services/     # Бизнес-логика (цены, промокоды, бонусы, бронирования, CMS)
│   │   └── api/v1/       # REST API + WebSockets
│   └── tests/            # Интеграционные тесты (pytest)
└── frontend/
    └── src/
        ├── api/          # Типизированный Axios-клиент и WebSocket-хук
        ├── store/        # Zustand (корзина, авторизация)
        ├── components/   # Header, ProductCard, ModifierModal, CartDrawer, BookingForm
        └── pages/        # MenuPage, BookingPage, CheckoutPage, ProfilePage, AdminPanelPage
```

## Быстрый запуск через Docker Compose

1. Скопируйте файл окружения:
   ```bash
   cp .env.example .env
   ```
2. Поднимите весь стек:
   ```bash
   docker compose up --build
   ```
3. Откройте в браузере:
   - Сайт: `http://localhost`
   - Swagger OpenAPI: `http://localhost/api/v1/docs` (или `http://localhost:8000/docs`)
   - Healthcheck: `http://localhost/health`
   - Prometheus метрики: `http://localhost/metrics`

При старте `backend` автоматически применяет миграции `alembic upgrade head` и запускает идемпотентный `seed.py`.

## Локальная разработка

### Backend
```bash
cd backend
uv sync
uv run alembic upgrade head
uv run python -m app.seed
uv run uvicorn app.main:app --reload
```

### Frontend
```bash
cd frontend
npm install
npm run dev
```

### Проверка качества и тесты
```bash
cd backend
uv run ruff check .
uv run pytest
```

## Демо-доступы (создаются автоматически через `seed.py`)

| Роль | Телефон | Пароль |
|---|---|---|
| Администратор | `+79990000001` | `admin123` |
| Бариста | `+79990000002` | `barista123` |
| Гость (100 бонусов) | `+79990000003` | `guest123` |

- Активный промокод: **`COFFEE15`** (скидка 15% при заказе от 300 ₽).
- В разделе `/admin` доступны кнопки быстрого «Демо-входа» для тестирования.
