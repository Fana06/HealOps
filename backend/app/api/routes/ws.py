from fastapi import APIRouter, Query, WebSocket, WebSocketDisconnect, status

from app.core.security import decode_access_token
from app.services.worker_service import live_manager


router = APIRouter(tags=["websocket"])


@router.websocket("/ws/live")
async def websocket_live(
    websocket: WebSocket,
    token: str = Query(default=""),
) -> None:
    if not token:
        await websocket.close(code=status.WS_1008_POLICY_VIOLATION)
        return
    try:
        decode_access_token(token)
    except ValueError:
        await websocket.close(code=status.WS_1008_POLICY_VIOLATION)
        return

    await live_manager.connect(websocket)
    try:
        while True:
            # Keep connection open; ignore client pings/messages
            await websocket.receive_text()
    except WebSocketDisconnect:
        live_manager.disconnect(websocket)
