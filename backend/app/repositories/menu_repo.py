from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.models import Category, Modifier, Product


class MenuRepository:
    def __init__(self, db: AsyncSession) -> None:
        self.db = db

    async def get_active_menu_tree(self) -> list[Category]:
        stmt = (
            select(Category)
            .where(Category.is_active.is_(True))
            .options(selectinload(Category.products).selectinload(Product.modifiers))
            .order_by(Category.sort_order.asc(), Category.id.asc())
        )
        result = await self.db.execute(stmt)
        return list(result.scalars().all())

    async def get_all_categories(self) -> list[Category]:
        stmt = select(Category).order_by(Category.sort_order.asc(), Category.id.asc())
        result = await self.db.execute(stmt)
        return list(result.scalars().all())

    async def get_category(self, category_id: int) -> Category | None:
        return await self.db.get(Category, category_id)

    async def get_category_by_slug(self, slug: str) -> Category | None:
        result = await self.db.execute(select(Category).where(Category.slug == slug))
        return result.scalar_one_or_none()

    async def get_all_products(self) -> list[Product]:
        stmt = (
            select(Product)
            .options(selectinload(Product.modifiers))
            .order_by(Product.category_id.asc(), Product.id.asc())
        )
        result = await self.db.execute(stmt)
        return list(result.scalars().all())

    async def get_product(self, product_id: int) -> Product | None:
        stmt = (
            select(Product).where(Product.id == product_id).options(selectinload(Product.modifiers))
        )
        result = await self.db.execute(stmt)
        return result.scalar_one_or_none()

    async def get_products_by_ids(self, product_ids: list[int]) -> dict[int, Product]:
        if not product_ids:
            return {}
        stmt = (
            select(Product)
            .where(Product.id.in_(product_ids))
            .options(selectinload(Product.modifiers))
        )
        result = await self.db.execute(stmt)
        return {p.id: p for p in result.scalars().all()}

    async def replace_modifiers(
        self,
        product: Product,
        modifiers: list[Modifier],
    ) -> None:
        product.modifiers.clear()
        await self.db.flush()
        for mod in modifiers:
            product.modifiers.append(mod)
        await self.db.flush()
