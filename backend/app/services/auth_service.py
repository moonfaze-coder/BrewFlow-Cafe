from fastapi import HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.security import (
    create_token_pair,
    decode_token,
    hash_password,
    verify_password,
)
from app.models import BonusReason, BonusTransaction, User, UserRole
from app.repositories.user_repo import UserRepository
from app.schemas.auth import (
    BonusTransactionOut,
    LoginRequest,
    RegisterRequest,
    TokenResponse,
    UserOut,
    UserProfileOut,
)

WELCOME_BONUS_AMOUNT = 100


class AuthService:
    def __init__(self, db: AsyncSession) -> None:
        self.db = db
        self.repo = UserRepository(db)

    async def register(self, data: RegisterRequest) -> TokenResponse:
        if await self.repo.get_by_phone(data.phone):
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Пользователь с таким номером телефона уже зарегистрирован",
            )
        if data.email and await self.repo.get_by_email(str(data.email)):
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Пользователь с таким email уже зарегистрирован",
            )

        user = User(
            phone=data.phone,
            email=str(data.email) if data.email else None,
            name=data.name.strip(),
            role=UserRole.CUSTOMER,
            bonus_balance=WELCOME_BONUS_AMOUNT,
            password_hash=hash_password(data.password),
        )
        await self.repo.create(user)

        self.db.add(
            BonusTransaction(
                user_id=user.id,
                order_id=None,
                amount=WELCOME_BONUS_AMOUNT,
                reason=BonusReason.WELCOME_BONUS,
            )
        )
        await self.db.commit()
        await self.db.refresh(user)

        access_token, refresh_token = create_token_pair(user.id, user.role)
        return TokenResponse(
            access_token=access_token,
            refresh_token=refresh_token,
            user=UserOut.model_validate(user),
        )

    async def login(self, data: LoginRequest) -> TokenResponse:
        user = await self.repo.get_by_phone(data.phone)
        if user is None or not verify_password(data.password, user.password_hash):
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Неверный номер телефона или пароль",
            )

        access_token, refresh_token = create_token_pair(user.id, user.role)
        return TokenResponse(
            access_token=access_token,
            refresh_token=refresh_token,
            user=UserOut.model_validate(user),
        )

    async def refresh(self, refresh_token: str) -> TokenResponse:
        payload = decode_token(refresh_token, expected_type="refresh")
        user_id = int(payload["sub"])
        user = await self.repo.get_by_id(user_id)
        if user is None:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Пользователь не найден",
            )
        access_token, new_refresh_token = create_token_pair(user.id, user.role)
        return TokenResponse(
            access_token=access_token,
            refresh_token=new_refresh_token,
            user=UserOut.model_validate(user),
        )

    async def get_profile(self, user: User) -> UserProfileOut:
        transactions = await self.repo.get_bonus_transactions(user.id)
        return UserProfileOut(
            id=user.id,
            phone=user.phone,
            email=user.email,
            name=user.name,
            role=user.role,
            bonus_balance=user.bonus_balance,
            created_at=user.created_at,
            bonus_transactions=[BonusTransactionOut.model_validate(tx) for tx in transactions],
        )
