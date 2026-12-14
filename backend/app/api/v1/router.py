from fastapi import APIRouter

from app.api.v1 import admin, auth, bookings, menu, orders, settings, ws

api_router = APIRouter(prefix="/api/v1")
api_router.include_router(auth.router)
api_router.include_router(menu.router)
api_router.include_router(orders.router)
api_router.include_router(bookings.router)
api_router.include_router(settings.router)
api_router.include_router(admin.router)
api_router.include_router(ws.router)
