import asyncio
from datetime import UTC, datetime, timedelta
from decimal import Decimal

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import async_session_factory
from app.core.security import hash_password
from app.models import (
    BonusReason,
    BonusTransaction,
    Category,
    Modifier,
    Product,
    PromoCode,
    SiteSetting,
    User,
    UserRole,
)

DEFAULT_SITE_SETTINGS: dict[str, str] = {
    "cafe_name": "BrewFlow Cafe",
    "hero_title": "Спешелти-кофе и свежая выпечка к вашему ритму",
    "hero_banner_url": "https://images.unsplash.com/photo-1495474472287-4d71bcdd2085?auto=format&fit=crop&w=1400&q=80",
    "address": "ул. Покровка, 18, Москва",
    "working_hours": "Ежедневно 08:00 — 22:00",
    "phone": "+7 (495) 123-45-67",
    "promo_banner_text": (
        "Скидка 15% на первый заказ по промокоду COFFEE15 • +100 бонусов при регистрации"
    ),
}

DRINK_MODIFIERS = [
    ("Объём", "S (250 мл)", Decimal("0.00"), True),
    ("Объём", "M (350 мл)", Decimal("50.00"), True),
    ("Объём", "L (450 мл)", Decimal("90.00"), True),
    ("Молоко", "Обычное", Decimal("0.00"), True),
    ("Молоко", "Овсяное", Decimal("60.00"), True),
    ("Молоко", "Кокосовое", Decimal("70.00"), True),
    ("Сироп", "Ванильный", Decimal("40.00"), False),
    ("Сироп", "Солёная карамель", Decimal("40.00"), False),
    ("Сироп", "Фундук", Decimal("40.00"), False),
]

BLACK_COFFEE_MODIFIERS = [
    ("Объём", "S (200 мл)", Decimal("0.00"), True),
    ("Объём", "M (300 мл)", Decimal("40.00"), True),
    ("Объём", "L (400 мл)", Decimal("80.00"), True),
    ("Сироп", "Без сиропа", Decimal("0.00"), False),
    ("Сироп", "Кленовый", Decimal("45.00"), False),
]


async def seed_database(db: AsyncSession) -> None:
    # 1. Site settings
    for key, value in DEFAULT_SITE_SETTINGS.items():
        existing = await db.get(SiteSetting, key)
        if existing is None:
            db.add(SiteSetting(key=key, value=value))

    # 2. Demo users (admin, barista, customer)
    demo_users = [
        ("+79990000001", "admin@brewflow.cafe", "Анна (Администратор)", UserRole.ADMIN, "admin123"),
        (
            "+79990000002",
            "barista@brewflow.cafe",
            "Максим (Бариста)",
            UserRole.BARISTA,
            "barista123",
        ),
        ("+79990000003", "guest@brewflow.cafe", "Дмитрий (Гость)", UserRole.CUSTOMER, "guest123"),
    ]
    for phone, email, name, role, raw_password in demo_users:
        result = await db.execute(select(User).where(User.phone == phone))
        if result.scalar_one_or_none() is None:
            user = User(
                phone=phone,
                email=email,
                name=name,
                role=role,
                bonus_balance=100,
                password_hash=hash_password(raw_password),
            )
            db.add(user)
            await db.flush()
            db.add(
                BonusTransaction(
                    user_id=user.id,
                    order_id=None,
                    amount=100,
                    reason=BonusReason.WELCOME_BONUS,
                )
            )

    # 3. Promo code COFFEE15
    promo_result = await db.execute(select(PromoCode).where(PromoCode.code == "COFFEE15"))
    if promo_result.scalar_one_or_none() is None:
        db.add(
            PromoCode(
                code="COFFEE15",
                discount_percent=15,
                min_order_amount=Decimal("300.00"),
                max_uses=1000,
                used_count=0,
                expires_at=datetime.now(UTC) + timedelta(days=365),
                is_active=True,
            )
        )

    # 4. Categories & 12 products
    existing_cats = (await db.execute(select(Category))).scalars().all()
    if not existing_cats:
        categories_spec = [
            ("Кофе", "coffee", 1),
            ("Авторские напитки", "signature", 2),
            ("Завтраки", "breakfasts", 3),
            ("Десерты", "desserts", 4),
        ]
        cat_map: dict[str, Category] = {}
        for name, slug, sort_order in categories_spec:
            cat = Category(name=name, slug=slug, sort_order=sort_order, is_active=True)
            db.add(cat)
            await db.flush()
            cat_map[slug] = cat

        products_spec = [
            # Кофе (3)
            (
                "coffee",
                "Капучино",
                "Классический двойной эспрессо из зерна Эфиопии с шелковистой молочной пеной.",
                Decimal("260.00"),
                250,
                145,
                "https://images.unsplash.com/photo-1572442388796-11668a67e53d?auto=format&fit=crop&w=800&q=80",
                DRINK_MODIFIERS,
            ),
            (
                "coffee",
                "Флэт Уайт",
                "Насыщенный двойной ристретто с тонким слоем бархатистого микропенного молока.",
                Decimal("280.00"),
                220,
                130,
                "https://images.unsplash.com/photo-1577968897966-3d4325b36b61?auto=format&fit=crop&w=800&q=80",
                DRINK_MODIFIERS,
            ),
            (
                "coffee",
                "Фильтр-кофе V60",
                "Чистая чашка альтернативного заваривания с нотами жасмина, бергамота и персика.",
                Decimal("240.00"),
                250,
                5,
                "https://images.unsplash.com/photo-1544787219-7f47ccb76574?auto=format&fit=crop&w=800&q=80",
                BLACK_COFFEE_MODIFIERS,
            ),
            # Авторские напитки (3)
            (
                "signature",
                "Раф Солёная карамель",
                "Нежный сливочный раф с домашней солёной карамелью и бурбонской ванилью.",
                Decimal("340.00"),
                300,
                290,
                "https://images.unsplash.com/photo-1461023058943-07fcbe16d735?auto=format&fit=crop&w=800&q=80",
                DRINK_MODIFIERS,
            ),
            (
                "signature",
                "Матча Латте",
                "Церемониальный японский чай матча сорта Удзи со взбитым молоком.",
                Decimal("330.00"),
                300,
                160,
                "https://images.unsplash.com/photo-1515823064-d6e0c04616a7?auto=format&fit=crop&w=800&q=80",
                DRINK_MODIFIERS,
            ),
            (
                "signature",
                "Айс-латте Лаванда",
                "Освежающий холодный латте со льдом и натуральным лавандовым сиропом.",
                Decimal("320.00"),
                350,
                175,
                "https://images.unsplash.com/photo-1517701550927-30cf4ba1dba5?auto=format&fit=crop&w=800&q=80",
                DRINK_MODIFIERS,
            ),
            # Завтраки (3)
            (
                "breakfasts",
                "Авокадо-тост с яйцом пашот",
                "Ремесленный хлеб на закваске, спелый авокадо, яйцо пашот, микрозелень и кунжут.",
                Decimal("460.00"),
                240,
                410,
                "https://images.unsplash.com/photo-1525351484163-7529414344d8?auto=format&fit=crop&w=800&q=80",
                [],
            ),
            (
                "breakfasts",
                "Сырники из рикотты",
                "Воздушные сырники с ягодным конфитюром, греческим йогуртом и мятой.",
                Decimal("390.00"),
                220,
                380,
                "https://images.unsplash.com/photo-1565299543923-37dd37887442?auto=format&fit=crop&w=800&q=80",
                [],
            ),
            (
                "breakfasts",
                "Скрэмбл с лососем и бриошью",
                "Нежный скрэмбл со слабосолёным лососем, сливочным сыром и поджаренной бриошью.",
                Decimal("520.00"),
                260,
                490,
                "https://images.unsplash.com/photo-1533089860892-a7c6f0a88666?auto=format&fit=crop&w=800&q=80",
                [],
            ),
            # Десерты (3)
            (
                "desserts",
                "Миндальный круассан",
                "Хрустящее слоёное тесто на сливочном масле с миндальным кремом франжипан.",
                Decimal("290.00"),
                130,
                420,
                "https://images.unsplash.com/photo-1555507036-ab1f4038808a?auto=format&fit=crop&w=800&q=80",
                [],
            ),
            (
                "desserts",
                "Чизкейк Сан-Себастьян",
                "Обожжённый баскский чизкейк с нежной кремовой сердцевиной и соусом из шоколада.",
                Decimal("360.00"),
                160,
                440,
                "https://images.unsplash.com/photo-1533134242443-d4fd215305ad?auto=format&fit=crop&w=800&q=80",
                [],
            ),
            (
                "desserts",
                "Фисташковый тарт с малиной",
                "Песочная основа с кремом из сицилийской фисташки и свежей малиной.",
                Decimal("340.00"),
                140,
                390,
                "https://images.unsplash.com/photo-1488477181946-6428a0291777?auto=format&fit=crop&w=800&q=80",
                [],
            ),
        ]

        for cat_slug, name, desc, price, weight, cal, img, mods in products_spec:
            product = Product(
                category_id=cat_map[cat_slug].id,
                name=name,
                description=desc,
                base_price=price,
                weight_grams=weight,
                calories=cal,
                image_url=img,
                is_available=True,
            )
            db.add(product)
            await db.flush()
            for group_name, mod_name, price_delta, is_req in mods:
                db.add(
                    Modifier(
                        product_id=product.id,
                        group_name=group_name,
                        name=mod_name,
                        price_delta=price_delta,
                        is_required=is_req,
                    )
                )

    await db.commit()


async def main() -> None:
    async with async_session_factory() as session:
        await seed_database(session)


if __name__ == "__main__":
    asyncio.run(main())
