import asyncio
import json
from uuid import UUID

from fastapi import APIRouter, WebSocket, WebSocketDisconnect

from app.core.database import async_session_factory
from app.core.redis import BARISTA_ORDERS_CHANNEL, order_channel, redis_manager
from app.repositories.order_repo import OrderRepository

router = APIRouter(tags=["WebSockets"])


async def _stream_redis_channel(websocket: WebSocket, channel_name: str) -> None:
    if redis_manager.client is None:
        # Keep socket open even if Redis is unavailable (e.g. local test mode)
        try:
            while True:
                await websocket.receive_text()
        except WebSocketDisconnect:
            return

    pubsub = redis_manager.client.pubsub()
    await pubsub.subscribe(channel_name)

    async def reader() -> None:
        async for message in pubsub.listen():
            if message.get("type") == "message":
                data = message.get("data")
                if isinstance(data, str):
                    await websocket.send_text(data)
                else:
                    await websocket.send_text(json.dumps(data, default=str))

    reader_task = asyncio.create_task(reader())
    try:
        while True:
            await websocket.receive_text()
    except WebSocketDisconnect:
        pass
    finally:
        reader_task.cancel()
        await pubsub.unsubscribe(channel_name)
        await pubsub.aclose()


@router.websocket("/ws/orders/{order_id}")
async def ws_order_status(websocket: WebSocket, order_id: UUID) -> None:
    await websocket.accept()
    async with async_session_factory() as db:
        order = await OrderRepository(db).get_by_id(order_id)
        if order is not None:
            await websocket.send_json(
                {
                    "event": "snapshot",
                    "order_id": str(order.id),
                    "order_number": order.order_number,
                    "status": order.status.value,
                }
            )
    await _stream_redis_channel(websocket, order_channel(str(order_id)))


@router.websocket("/ws/barista/orders")
async def ws_barista_orders(websocket: WebSocket) -> None:
    await websocket.accept()
    await websocket.send_json({"event": "connected", "channel": BARISTA_ORDERS_CHANNEL})
    await _stream_redis_channel(websocket, BARISTA_ORDERS_CHANNEL)
