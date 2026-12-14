from fastapi import HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.redis import MENU_CACHE_KEY, MENU_CACHE_TTL, redis_manager
from app.models import Category, Modifier, Product
from app.repositories.menu_repo import MenuRepository
from app.schemas.menu import (
    CategoryCreate,
    CategoryOut,
    CategoryUpdate,
    CategoryWithProductsOut,
    ProductCreate,
    ProductOut,
    ProductUpdate,
)


class MenuService:
    def __init__(self, db: AsyncSession) -> None:
        self.db = db
        self.repo = MenuRepository(db)

    async def get_public_menu(self) -> list[CategoryWithProductsOut]:
        cached = await redis_manager.get_json(MENU_CACHE_KEY)
        if cached is not None:
            return [CategoryWithProductsOut.model_validate(item) for item in cached]

        categories = await self.repo.get_active_menu_tree()
        result = [CategoryWithProductsOut.model_validate(cat) for cat in categories]
        await redis_manager.set_json(
            MENU_CACHE_KEY,
            [item.model_dump(mode="json") for item in result],
            ttl=MENU_CACHE_TTL,
        )
        return result

    async def invalidate_menu_cache(self) -> None:
        await redis_manager.delete(MENU_CACHE_KEY)

    async def list_categories(self) -> list[CategoryOut]:
        cats = await self.repo.get_all_categories()
        return [CategoryOut.model_validate(c) for c in cats]

    async def create_category(self, data: CategoryCreate) -> CategoryOut:
        if await self.repo.get_category_by_slug(data.slug):
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Категория с таким slug уже существует",
            )
        cat = Category(**data.model_dump())
        self.db.add(cat)
        await self.db.commit()
        await self.db.refresh(cat)
        await self.invalidate_menu_cache()
        return CategoryOut.model_validate(cat)

    async def update_category(self, category_id: int, data: CategoryUpdate) -> CategoryOut:
        cat = await self.repo.get_category(category_id)
        if cat is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND, detail="Категория не найдена"
            )
        updates = data.model_dump(exclude_unset=True)
        for field, value in updates.items():
            setattr(cat, field, value)
        await self.db.commit()
        await self.db.refresh(cat)
        await self.invalidate_menu_cache()
        return CategoryOut.model_validate(cat)

    async def list_products(self) -> list[ProductOut]:
        products = await self.repo.get_all_products()
        return [ProductOut.model_validate(p) for p in products]

    async def create_product(self, data: ProductCreate) -> ProductOut:
        category = await self.repo.get_category(data.category_id)
        if category is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND, detail="Категория не найдена"
            )

        product = Product(
            category_id=data.category_id,
            name=data.name,
            description=data.description,
            base_price=data.base_price,
            weight_grams=data.weight_grams,
            calories=data.calories,
            image_url=data.image_url,
            is_available=data.is_available,
        )
        self.db.add(product)
        await self.db.flush()

        for mod_data in data.modifiers:
            self.db.add(Modifier(product_id=product.id, **mod_data.model_dump()))

        await self.db.commit()
        created = await self.repo.get_product(product.id)
        await self.invalidate_menu_cache()
        return ProductOut.model_validate(created)

    async def update_product(self, product_id: int, data: ProductUpdate) -> ProductOut:
        product = await self.repo.get_product(product_id)
        if product is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Блюдо не найдено")

        updates = data.model_dump(exclude_unset=True)
        modifiers_payload = updates.pop("modifiers", None)

        if "category_id" in updates:
            category = await self.repo.get_category(updates["category_id"])
            if category is None:
                raise HTTPException(
                    status_code=status.HTTP_404_NOT_FOUND,
                    detail="Категория не найдена",
                )

        for field, value in updates.items():
            setattr(product, field, value)

        if modifiers_payload is not None:
            new_modifiers = [Modifier(product_id=product.id, **m) for m in modifiers_payload]
            await self.repo.replace_modifiers(product, new_modifiers)

        await self.db.commit()
        updated = await self.repo.get_product(product_id)
        await self.invalidate_menu_cache()
        return ProductOut.model_validate(updated)

    async def delete_product(self, product_id: int) -> None:
        product = await self.repo.get_product(product_id)
        if product is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Блюдо не найдено")
        await self.db.delete(product)
        await self.db.commit()
        await self.invalidate_menu_cache()

    async def toggle_stop_list(self, product_id: int, is_available: bool) -> ProductOut:
        product = await self.repo.get_product(product_id)
        if product is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Блюдо не найдено")
        product.is_available = is_available
        await self.db.commit()
        updated = await self.repo.get_product(product_id)
        await self.invalidate_menu_cache()
        return ProductOut.model_validate(updated)
