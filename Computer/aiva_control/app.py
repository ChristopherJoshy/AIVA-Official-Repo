from __future__ import annotations

import asyncio
import ipaddress
import math
import secrets
import time
import uuid
from contextlib import asynccontextmanager, suppress
from dataclasses import dataclass
from pathlib import Path
from typing import Any, Callable
from urllib.parse import urlsplit

from fastapi import Body, Depends, FastAPI, HTTPException, Query, Request, Response
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from . import __version__
from .config import Settings, _LOOPBACK_HOSTS
from .desktop import DesktopService
from .discovery import LanDiscovery
from .files import FileAccessError, ReadOnlyFiles
from .models import DesktopInput, DesktopSessionRequest, PairRequest
from .network import local_addresses, preferred_local_address
from .pairing import PairingManager
from .storage import DeviceStore, Principal
from .system_info import system_snapshot

WEB_ROOT = Path(__file__).parent / "web"
VALID_PERMISSIONS = {"system.read", "files.read", "screen.view", "screen.control"}


@dataclass
class PendingPairing:
    id: str
    ticket: str
    name: str
    permissions: set[str]
    expires_at: float
    approved: bool = False


def _load_device_id(data_dir: Path) -> str:
    data_dir.mkdir(parents=True, exist_ok=True)
    identity_file = data_dir / "device-id"
    try:
        device_id = identity_file.read_text(encoding="ascii").strip()
        return str(uuid.UUID(device_id))
    except (OSError, ValueError, UnicodeError):
        device_id = str(uuid.uuid4())
        identity_file.write_text(device_id, encoding="ascii")
        return device_id


def create_app(
    settings: Settings | None = None,
    *,
    desktop: DesktopService | None = None,
    discovery: LanDiscovery | None = None,
) -> FastAPI:
    settings = settings or Settings.from_env()
    settings.validate()
    local_only = settings.host in _LOOPBACK_HOSTS
    device_id = _load_device_id(settings.data_dir)
    store = DeviceStore(settings.data_dir / "controllers.sqlite3", settings.session_ttl_seconds)
    pairing = PairingManager(settings.pairing_code_ttl_seconds)
    pending: PendingPairing | None = None
    desktop_service = desktop or DesktopService(
        settings.desktop_session_ttl_seconds,
        settings.desktop_consent_timeout_seconds,
    )
    files = ReadOnlyFiles(settings.allowed_roots, private=settings.data_dir)
    lan_discovery = discovery or LanDiscovery(settings, device_id)

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        store.initialize()
        await asyncio.to_thread(lan_discovery.start)
        address = preferred_local_address()
        if address and not local_only:
            print(f"AIVA Connect on this Wi-Fi: {settings.scheme}://{address}:{settings.port}")
        else:
            print(f"AIVA Connect on this computer only: {settings.scheme}://127.0.0.1:{settings.port}")
        print(f"Local screen-session monitor: {settings.scheme}://127.0.0.1:{settings.port}/host")
        print("Keep this terminal private. The agent does not require internet access.")
        watcher = asyncio.create_task(desktop_service.watch_windows_desktop())
        try:
            yield
        finally:
            watcher.cancel()
            with suppress(asyncio.CancelledError):
                await watcher
            await desktop_service.stop_all()
            await asyncio.to_thread(lan_discovery.stop)

    app = FastAPI(
        title="AIVA Connect Agent",
        version=__version__,
        docs_url=None,
        redoc_url=None,
        openapi_url=None,
        lifespan=lifespan,
    )
    app.state.settings = settings
    app.state.device_id = device_id
    app.state.store = store
    app.state.pairing = pairing
    app.state.desktop = desktop_service
    app.state.discovery = lan_discovery
    app.state.files = files

    @app.middleware("http")
    async def security_headers(request: Request, call_next: Callable[..., Any]) -> Response:
        response = await call_next(request)
        response.headers.setdefault("X-Content-Type-Options", "nosniff")
        response.headers.setdefault("Referrer-Policy", "no-referrer")
        response.headers.setdefault("X-Frame-Options", "DENY")
        response.headers.setdefault("Permissions-Policy", "camera=(), microphone=(), geolocation=()")
        if request.url.path == "/static/sw.js":
            response.headers.setdefault("Service-Worker-Allowed", "/")
        response.headers.setdefault(
            "Content-Security-Policy",
            "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' blob: data:; "
            "connect-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'; form-action 'self'",
        )
        if request.url.path.startswith("/api/"):
            response.headers["Cache-Control"] = "no-store"
        if settings.secure_cookie:
            response.headers.setdefault("Strict-Transport-Security", "max-age=31536000")
        return response

    async def get_principal(request: Request) -> Principal:
        authorization = request.headers.get("authorization", "")
        token = ""
        if authorization.lower().startswith("bearer "):
            token = authorization[7:].strip()
        if not token:
            token = request.cookies.get("aiva_session", "")
        if not token or len(token) > 256:
            raise HTTPException(status_code=401, detail="Pair this controller to continue")
        principal = store.authenticate(token)
        if principal is None:
            raise HTTPException(status_code=401, detail="Controller session is expired or revoked")
        return principal

    def require_permission(permission: str) -> Callable[..., Any]:
        async def dependency(principal: Principal = Depends(get_principal)) -> Principal:
            if permission not in principal.permissions:
                raise HTTPException(status_code=403, detail=f"This controller lacks {permission} permission")
            return principal

        return dependency

    @app.get("/api/v1/health")
    async def health() -> dict[str, object]:
        return {
            "status": "ok",
            "service": "aiva-control-agent",
            "version": __version__,
            "device_id": device_id,
            "device_name": settings.agent_name,
            "transport": "local-network",
        }

    def require_loopback(request: Request) -> None:
        """Validate the peer and Host separately, then require same-origin writes from the monitor."""
        remote_host = request.client.host if request.client else ""
        try:
            is_loopback = ipaddress.ip_address(remote_host).is_loopback
        except ValueError:
            is_loopback = False
        if not is_loopback:
            raise HTTPException(status_code=404, detail="Not found")
        host = request.headers.get("host", "")
        try:
            authority = urlsplit(f"{request.url.scheme}://{host}")
            valid_host = authority.hostname in _LOOPBACK_HOSTS
            valid_host = valid_host and authority.netloc == host and authority.username is None
            _ = authority.port
        except ValueError:
            valid_host = False
        if not valid_host:
            raise HTTPException(status_code=404, detail="Not found")
        if request.method not in {"GET", "HEAD"}:
            origin = f"{request.url.scheme}://{host}"
            if request.headers.get("origin") != origin or request.headers.get("x-aiva-local") != "1":
                raise HTTPException(status_code=403, detail="Use the local AIVA monitor")

    @app.get("/api/v1/local/desktop/status")
    async def local_desktop_status(request: Request) -> dict[str, object]:
        require_loopback(request)
        session = await desktop_service.status()
        if session is None:
            if await desktop_service.approval_pending():
                return {"active": False, "pending": True}
            return {"active": False}
        return {
            "active": True,
            "controller_name": session.device_name,
            "control_enabled": session.control_enabled,
            "expires_at": session.expires_at,
        }

    @app.post("/api/v1/local/desktop/stop", status_code=204)
    async def local_stop_desktop(request: Request) -> Response:
        require_loopback(request)
        await desktop_service.stop_all()
        return Response(status_code=204)

    @app.get("/api/v1/devices/discover")
    async def discover_devices() -> dict[str, object]:
        devices = lan_discovery.snapshot()
        if not any(item.get("id") == device_id for item in devices):
            address = "127.0.0.1" if local_only else settings.host
            if address in {"0.0.0.0", "::"}:
                address = preferred_local_address() or "127.0.0.1"
            authority = f"[{address}]" if ":" in address else address
            devices.insert(
                0,
                {
                    "id": device_id,
                    "name": settings.agent_name,
                    "addresses": [address],
                    "port": settings.port,
                    "scheme": settings.scheme,
                    "url": f"{settings.scheme}://{authority}:{settings.port}",
                    "online": True,
                    "is_this_device": True,
                    "reachable_from_phone": address not in _LOOPBACK_HOSTS,
                },
            )
        return {
            "transport": "same local Wi-Fi/LAN",
            "discovery_available": bool(getattr(lan_discovery, "available", False)),
            "devices": devices,
        }

    @app.post("/api/v1/pair")
    async def pair(request: PairRequest, http_request: Request, response: Response) -> dict[str, object]:
        nonlocal pending
        name = request.controller_name.strip()
        if not name:
            raise HTTPException(status_code=422, detail="Controller name cannot be blank")
        permissions = set(request.permissions)
        if not permissions <= VALID_PERMISSIONS:
            raise HTTPException(status_code=422, detail="Requested permission is not supported")
        remote_ip = http_request.client.host if http_request.client else "unknown"
        try:
            pairing.consume(request.code, remote_ip)
        except PermissionError as error:
            raise HTTPException(status_code=429, detail=str(error)) from None
        except TimeoutError as error:
            raise HTTPException(status_code=410, detail=str(error)) from None
        except ValueError as error:
            raise HTTPException(status_code=401, detail=str(error)) from None

        pending = PendingPairing(
            secrets.token_hex(8), secrets.token_urlsafe(32), name, permissions,
            time.monotonic() + settings.pairing_code_ttl_seconds,
        )
        response.status_code = 202
        return {"status": "pending", "ticket": pending.ticket, "expires_in_seconds": settings.pairing_code_ttl_seconds}

    @app.post("/api/v1/pair/claim")
    async def claim_pairing(response: Response, ticket: str = Body(embed=True, min_length=1, max_length=128, pattern=r"^[A-Za-z0-9_-]+$")) -> dict[str, object]:
        nonlocal pending
        if pending is None or pending.expires_at <= time.monotonic() or not secrets.compare_digest(pending.ticket, ticket):
            raise HTTPException(status_code=410, detail="Pairing expired or was denied. Get a new code from the laptop.")
        if not pending.approved:
            response.status_code = 202
            return {"status": "pending"}
        principal, token = store.create_controller(pending.name, pending.permissions)
        pending = None
        response.set_cookie(
            "aiva_session",
            token,
            max_age=settings.session_ttl_seconds,
            httponly=True,
            secure=settings.secure_cookie,
            samesite="strict",
            path="/",
        )
        return {
            "paired": True,
            "controller": {"id": principal.device_id, "name": principal.name},
            "permissions": sorted(principal.permissions),
        }

    @app.get("/api/v1/me")
    async def current_controller(principal: Principal = Depends(get_principal)) -> dict[str, object]:
        return {
            "id": principal.device_id,
            "name": principal.name,
            "permissions": sorted(principal.permissions),
            "paired_at": principal.created_at,
        }

    @app.get("/api/v1/agent")
    async def agent_settings(principal: Principal = Depends(get_principal)) -> dict[str, object]:
        addresses = local_addresses()
        return {
            "id": device_id,
            "name": settings.agent_name,
            "version": __version__,
            "transport": "same local Wi-Fi/LAN",
            "connected": bool(addresses),
            "addresses": addresses,
            "internet_required": False,
            "discovery_available": bool(getattr(lan_discovery, "available", False)),
            "controller": {
                "id": principal.device_id,
                "name": principal.name,
                "permissions": sorted(principal.permissions),
            },
        }

    @app.get("/api/v1/local/pairing")
    async def local_pairing_status(request: Request) -> dict[str, object]:
        require_loopback(request)
        current = None
        if pending is not None and pending.expires_at > time.monotonic():
            current = {"id": pending.id, "name": pending.name, "permissions": sorted(pending.permissions), "approved": pending.approved}
        return {"pending": current, "controllers": store.list_controllers()}

    @app.post("/api/v1/local/pairing/code")
    async def issue_pairing_code(request: Request) -> dict[str, object]:
        nonlocal pending
        require_loopback(request)
        pending = None
        code = pairing.rotate()
        return {"code": code, "expires_in_seconds": settings.pairing_code_ttl_seconds}

    @app.post("/api/v1/local/pairing/{request_id}/decision", status_code=204)
    async def decide_pairing(request: Request, request_id: str, approve: bool = Body(embed=True)) -> Response:
        nonlocal pending
        require_loopback(request)
        if pending is None or pending.id != request_id or pending.expires_at <= time.monotonic():
            raise HTTPException(status_code=404, detail="Pairing request is no longer pending")
        if approve:
            pending.approved = True
        else:
            pending = None
        return Response(status_code=204)

    @app.delete("/api/v1/local/controllers/{controller_id}", status_code=204)
    async def revoke_controller(request: Request, controller_id: str) -> Response:
        require_loopback(request)
        if not store.revoke(controller_id):
            raise HTTPException(status_code=404, detail="Paired controller was not found")
        await desktop_service.revoke_device(controller_id)
        return Response(status_code=204)

    @app.delete("/api/v1/me", status_code=204)
    async def disconnect_controller(principal: Principal = Depends(get_principal)) -> Response:
        store.revoke(principal.device_id)
        await desktop_service.revoke_device(principal.device_id)
        response = Response(status_code=204)
        response.delete_cookie("aiva_session", path="/", secure=settings.secure_cookie, httponly=True, samesite="strict")
        return response

    @app.get("/api/v1/system")
    async def system_details(
        principal: Principal = Depends(require_permission("system.read")),
    ) -> dict[str, object]:
        return system_snapshot(settings)

    @app.get("/api/v1/files/roots")
    async def approved_roots(
        principal: Principal = Depends(require_permission("files.read")),
    ) -> dict[str, object]:
        return {"roots": files.list_roots(), "access": "read-only"}

    @app.get("/api/v1/files")
    async def browse_files(
        root_id: str = Query(min_length=1, max_length=64),
        path: str = Query(default="", max_length=2048),
        offset: int = Query(default=0, ge=0),
        limit: int = Query(default=200, ge=1, le=200),
        principal: Principal = Depends(require_permission("files.read")),
    ) -> dict[str, object]:
        try:
            return files.browse(root_id, path, offset=offset, limit=limit)
        except FileAccessError as error:
            raise HTTPException(status_code=404, detail=str(error)) from None

    @app.get("/api/v1/files/download")
    async def download_file(
        root_id: str = Query(min_length=1, max_length=64),
        path: str = Query(min_length=1, max_length=2048),
        principal: Principal = Depends(require_permission("files.read")),
    ) -> FileResponse:
        try:
            target = files.resolve_download(root_id, path)
        except FileAccessError as error:
            raise HTTPException(status_code=404, detail=str(error)) from None
        return FileResponse(target, filename=target.name, content_disposition_type="attachment")

    @app.post("/api/v1/desktop/session")
    async def start_desktop_session(
        request: DesktopSessionRequest,
        principal: Principal = Depends(require_permission("screen.view")),
    ) -> dict[str, object]:
        if request.enable_control and "screen.control" not in principal.permissions:
            raise HTTPException(status_code=403, detail="This controller lacks screen.control permission")
        try:
            session = await desktop_service.start(principal, enable_control=request.enable_control)
        except PermissionError as error:
            raise HTTPException(status_code=403, detail=str(error)) from None
        except RuntimeError as error:
            raise HTTPException(status_code=409, detail=str(error)) from None
        return {
            "session_id": session.session_id,
            "control_enabled": session.control_enabled,
            "expires_at": session.expires_at,
            "expires_in_seconds": max(0, math.ceil(session.expires_at - time.time())),
        }

    @app.delete("/api/v1/desktop/session", status_code=204)
    async def stop_desktop_session(
        session_id: str | None = Query(default=None, min_length=1, max_length=128),
        principal: Principal = Depends(get_principal),
    ) -> Response:
        await desktop_service.stop(principal, session_id)
        return Response(status_code=204)

    @app.get("/api/v1/desktop/snapshot")
    async def desktop_snapshot(
        session_id: str = Query(min_length=1, max_length=128),
        principal: Principal = Depends(require_permission("screen.view")),
    ) -> Response:
        session = await desktop_service.active_for(principal, session_id)
        if session is None:
            raise HTTPException(status_code=409, detail="Start an approved screen session first")
        try:
            data, screen_width, screen_height, frame_width, frame_height = await desktop_service.capture_jpeg()
        except RuntimeError as error:
            await desktop_service.stop(principal, session_id)
            raise HTTPException(status_code=409, detail=str(error)) from None
        except OSError as error:
            raise HTTPException(status_code=503, detail=str(error)) from None
        if await desktop_service.active_for(principal, session_id) is None:
            raise HTTPException(status_code=409, detail="The screen session ended")
        return Response(
            content=data,
            media_type="image/jpeg",
            headers={
                "X-AIVA-Screen-Width": str(screen_width),
                "X-AIVA-Screen-Height": str(screen_height),
                "X-AIVA-Frame-Width": str(frame_width),
                "X-AIVA-Frame-Height": str(frame_height),
                "Cache-Control": "no-store",
            },
        )

    @app.post("/api/v1/desktop/input")
    async def desktop_input(
        command: DesktopInput,
        session_id: str = Query(min_length=1, max_length=128),
        principal: Principal = Depends(require_permission("screen.control")),
    ) -> dict[str, bool]:
        session = await desktop_service.active_for(principal, session_id)
        if session is None or not session.control_enabled:
            raise HTTPException(status_code=409, detail="An approved control session is not active")
        try:
            await desktop_service.apply_active_input(command, session)
        except PermissionError as error:
            raise HTTPException(status_code=403, detail=str(error)) from None
        except RuntimeError as error:
            await desktop_service.stop(principal, session_id)
            raise HTTPException(status_code=409, detail=str(error)) from None
        except (OSError, ValueError) as error:
            raise HTTPException(status_code=400, detail=str(error)) from None
        return {"accepted": True}

    @app.get("/", include_in_schema=False)
    async def home() -> FileResponse:
        return FileResponse(WEB_ROOT / "index.html")

    @app.get("/host", include_in_schema=False)
    async def local_host_monitor(request: Request) -> FileResponse:
        require_loopback(request)
        return FileResponse(WEB_ROOT / "host.html")

    app.mount("/static", StaticFiles(directory=WEB_ROOT), name="static")
    return app
