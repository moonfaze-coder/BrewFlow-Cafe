from decimal import Decimal

from pydantic import BaseModel, ConfigDict, Field


class ModifierBase(BaseModel):
    group_name: str = Field(..., min_length=1, max_length=80)
    name: str = Field(..., min_length=1, max_length=120)
    price_delta: Decimal = Field(default=Decimal("0.00"), ge=0, max_digits=10, decimal_places=2)
    is_required: bool = False


class ModifierCreate(ModifierBase):
    pass


class ModifierOut(ModifierBase):
    model_config = ConfigDict(from_attributes=True)

    id: int
    product_id: int


class ProductBase(BaseModel):
    category_id: int = Field(..., gt=0)
    name: str = Field(..., min_length=2, max_length=160)
    description: str = Field(default="", max_length=2000)
    base_price: Decimal = Field(..., gt=0, max_digits=10, decimal_places=2)
    weight_grams: int = Field(default=250, ge=0, le=10000)
    calories: int = Field(default=0, ge=0, le=10000)
    image_url: str = Field(default="", max_length=512)
    is_available: bool = True


class ProductCreate(ProductBase):
    modifiers: list[ModifierCreate] = Field(default_factory=list)


class ProductUpdate(BaseModel):
    category_id: int | None = Field(default=None, gt=0)
    name: str | None = Field(default=None, min_length=2, max_length=160)
    description: str | None = Field(default=None, max_length=2000)
    base_price: Decimal | None = Field(default=None, gt=0, max_digits=10, decimal_places=2)
    weight_grams: int | None = Field(default=None, ge=0, le=10000)
    calories: int | None = Field(default=None, ge=0, le=10000)
    image_url: str | None = Field(default=None, max_length=512)
    is_available: bool | None = None
    modifiers: list[ModifierCreate] | None = None


class StopListUpdate(BaseModel):
    is_available: bool


class ProductOut(ProductBase):
    model_config = ConfigDict(from_attributes=True)

    id: int
    modifiers: list[ModifierOut] = Field(default_factory=list)


class CategoryBase(BaseModel):
    name: str = Field(..., min_length=2, max_length=120)
    slug: str = Field(..., min_length=2, max_length=120, pattern=r"^[a-z0-9\-_]+$")
    sort_order: int = Field(default=0, ge=0)
    is_active: bool = True


class CategoryCreate(CategoryBase):
    pass


class CategoryUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=2, max_length=120)
    slug: str | None = Field(default=None, min_length=2, max_length=120, pattern=r"^[a-z0-9\-_]+$")
    sort_order: int | None = Field(default=None, ge=0)
    is_active: bool | None = None


class CategoryOut(CategoryBase):
    model_config = ConfigDict(from_attributes=True)

    id: int


class CategoryWithProductsOut(CategoryOut):
    products: list[ProductOut] = Field(default_factory=list)
