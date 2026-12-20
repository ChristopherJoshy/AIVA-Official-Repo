from __future__ import annotations

import asyncio
import ctypes
import platform
import secrets
import threading
import time
from dataclasses import dataclass

from .models import DesktopInput
from .storage import Principal

_WM_CLOSE = 0x0010
_MB_YESNOCANCEL = 0x00000003
_MB_DEFBUTTON2 = 0x00000100
_MB_ICONWARNING = 0x00000030
_MB_TOPMOST = 0x00040000
_IDYES = 6
_INPUT_KEYBOARD = 1
_KEYEVENTF_UNICODE = 0x0004
_KEYEVENTF_KEYUP = 0x0002
_DESKTOP_READOBJECTS = 0x0001
_UOI_NAME = 2


@dataclass(frozen=True)
class ActiveDesktopSession:
    session_id: str
    device_id: str
    device_name: str
    control_enabled: bool
    expires_at: float


class DesktopService:
    def __init__(self, ttl_seconds: int = 300, consent_timeout_seconds: int = 60) -> None:
        self.ttl_seconds = ttl_seconds
        self.consent_timeout_seconds = consent_timeout_seconds
        self._active: ActiveDesktopSession | None = None
        self._lock = asyncio.Lock()
        self._pending: str | None = None
        self._approval_cancelled = False

    async def watch_windows_desktop(self) -> None:
        if platform.system() != "Windows":
            return
        while True:
            if (self._active or self._pending) and _windows_desktop_locked():
                await self.stop_all()
            await asyncio.sleep(0.25)

    async def start(self, principal: Principal, *, enable_control: bool) -> ActiveDesktopSession:
        async with self._lock:
            if self._active and self._active.expires_at > time.time():
                if self._active.device_id == principal.device_id:
                    if self._active.control_enabled == enable_control:
                        return self._active
                    raise RuntimeError("Stop the current session before changing screen permissions")
                raise RuntimeError("Another controller currently has an active screen session")
            self._active = None
            if self._pending:
                raise RuntimeError("A local screen approval request is already pending")
            self._pending = principal.device_id
            self._approval_cancelled = False

        try:
            try:
                approved = await asyncio.wait_for(
                    asyncio.to_thread(self._request_local_consent, principal.name, enable_control),
                    timeout=self.consent_timeout_seconds,
                )
            except TimeoutError:
                raise PermissionError("Windows screen approval timed out") from None
            if not approved:
                raise PermissionError("Screen session was not approved on the Windows computer")

            session = ActiveDesktopSession(
                session_id=secrets.token_urlsafe(24),
                device_id=principal.device_id,
                device_name=principal.name,
                control_enabled=enable_control,
                expires_at=time.time() + self.ttl_seconds,
            )
            async with self._lock:
                if self._approval_cancelled:
                    raise RuntimeError("The screen request was stopped before approval completed")
                if self._active and self._active.expires_at > time.time():
                    raise RuntimeError("Another controller started a screen session")
                self._active = session
            return session
        finally:
            async with self._lock:
                self._pending = None

    def _request_local_consent(self, controller_name: str, enable_control: bool) -> bool:
        """Default to No. The timer dismisses the dialog; start() enforces the actual deadline."""
        if platform.system() != "Windows":
            return False
        capability = "view and control the screen" if enable_control else "view the screen"
        message = (
            f"The paired controller '{controller_name}' is requesting permission to {capability}.\n\n"
            f"The session is limited to {self.ttl_seconds // 60} minutes. "
            "Approve only if you recognize this request."
        )
        try:
            user32 = ctypes.windll.user32
            from ctypes import wintypes

            user32.FindWindowW.restype = wintypes.HWND
            user32.FindWindowW.argtypes = [wintypes.LPCWSTR, wintypes.LPCWSTR]
            user32.PostMessageW.restype = wintypes.BOOL
            user32.PostMessageW.argtypes = [wintypes.HWND, wintypes.UINT, wintypes.WPARAM, wintypes.LPARAM]
            user32.MessageBoxW.restype = ctypes.c_int
            user32.MessageBoxW.argtypes = [wintypes.HWND, wintypes.LPCWSTR, wintypes.LPCWSTR, wintypes.UINT]
            title = f"AIVA approval — {secrets.token_hex(4)}"

            def dismiss_after_timeout() -> None:
                window = user32.FindWindowW(None, title)
                if window:
                    user32.PostMessageW(window, _WM_CLOSE, 0, 0)

            timer = threading.Timer(self.consent_timeout_seconds, dismiss_after_timeout)
            timer.daemon = True
            timer.start()
            try:
                result = user32.MessageBoxW(
                    None,
                    message,
                    title,
                    _MB_YESNOCANCEL | _MB_DEFBUTTON2 | _MB_ICONWARNING | _MB_TOPMOST,
                )
            finally:
                timer.cancel()
            return result == _IDYES
        except (AttributeError, OSError):
            return False

    async def active_for(self, principal: Principal, session_id: str | None = None) -> ActiveDesktopSession | None:
        async with self._lock:
            session = self._active
            if session is None or session.expires_at <= time.time():
                self._active = None
                return None
            if session.device_id != principal.device_id:
                return None
            if session_id is not None and (not session_id.isascii() or not secrets.compare_digest(session.session_id, session_id)):
                return None
            return session

    async def stop(self, principal: Principal, session_id: str | None = None) -> bool:
        async with self._lock:
            if session_id is None and self._pending == principal.device_id and not self._approval_cancelled:
                self._approval_cancelled = True
                return True
            if self._active is None or self._active.device_id != principal.device_id:
                return False
            if session_id is not None and self._active.session_id != session_id:
                return False
            self._active = None
            return True

    async def stop_all(self) -> bool:
        async with self._lock:
            if self._pending is not None and not self._approval_cancelled:
                self._approval_cancelled = True
                return True
            if self._active is None:
                return False
            self._active = None
            return True

    async def status(self) -> ActiveDesktopSession | None:
        async with self._lock:
            if self._active is not None and self._active.expires_at <= time.time():
                self._active = None
            return self._active

    async def approval_pending(self) -> bool:
        async with self._lock:
            return self._pending is not None and not self._approval_cancelled

    async def revoke_device(self, device_id: str) -> None:
        async with self._lock:
            if self._pending == device_id:
                self._approval_cancelled = True
            if self._active and self._active.device_id == device_id:
                self._active = None

    async def capture_jpeg(self) -> tuple[bytes, int, int, int, int]:
        return await asyncio.to_thread(self._capture_jpeg)

    @staticmethod
    def _capture_jpeg() -> tuple[bytes, int, int, int, int]:
        if platform.system() != "Windows":
            raise RuntimeError("Screen capture is available only on Windows in this build")
        if _windows_desktop_locked():
            raise RuntimeError("The Windows session is locked. Unlock it to continue screen sharing.")
        from io import BytesIO

        from PIL import ImageGrab

        image = ImageGrab.grab()
        screen_width, screen_height = image.size
        image.thumbnail((1600, 1000))
        frame_width, frame_height = image.size
        output = BytesIO()
        image.save(output, format="JPEG", quality=72, optimize=True)
        return output.getvalue(), screen_width, screen_height, frame_width, frame_height

    async def apply_input(self, command: DesktopInput, session: ActiveDesktopSession) -> None:
        if not session.control_enabled:
            raise PermissionError("This screen session is view-only")
        await asyncio.to_thread(self._apply_input, command)

    async def apply_active_input(self, command: DesktopInput, session: ActiveDesktopSession) -> None:
        """Keep dispatch under the session lock so that stop cannot race an accepted input."""
        async with self._lock:
            if self._active is not session or session.expires_at <= time.time():
                raise RuntimeError("An approved control session is not active")
            await self.apply_input(command, session)

    @staticmethod
    def _apply_input(command: DesktopInput) -> None:
        if platform.system() != "Windows":
            raise RuntimeError("Remote input is available only on Windows in this build")
        if _windows_desktop_locked():
            raise RuntimeError("The Windows session is locked. Unlock it to continue remote control.")
        import pyautogui

        try:
            DesktopService._dispatch_input(command, pyautogui)
        except pyautogui.FailSafeException:
            raise RuntimeError("The Windows mouse failsafe stopped remote control") from None

    @staticmethod
    def _dispatch_input(command: DesktopInput, pyautogui) -> None:
        pyautogui.FAILSAFE = True
        screen_width, screen_height = pyautogui.size()
        if command.action in {"move", "click", "scroll"}:
            x = min(screen_width - 1, round((command.x or 0) * max(screen_width - 1, 1)))
            y = min(screen_height - 1, round((command.y or 0) * max(screen_height - 1, 1)))
            if command.action == "move":
                pyautogui.moveTo(x, y, duration=0)
            elif command.action == "click":
                pyautogui.click(x=x, y=y, button=command.button)
            else:
                pyautogui.moveTo(x, y, duration=0)
                pyautogui.scroll(command.scroll_amount or 0)
            return
        if command.action == "key":
            allowed_keys = {
                "enter", "tab", "esc", "backspace", "delete", "space", "up", "down",
                "left", "right", "home", "end", "pageup", "pagedown", "ctrl", "alt",
                "shift", "win", "capslock", "f1", "f2", "f3", "f4", "f5", "f6",
                "f7", "f8", "f9", "f10", "f11", "f12",
            }
            key = (command.key or "").casefold()
            if key not in allowed_keys and not (len(key) == 1 and key.isascii() and key.isalnum()):
                raise ValueError("This key is not supported by the remote input API")
            pyautogui.press(key)
            return
        if command.action == "type":
            _send_unicode_text(command.text or "")


def _send_unicode_text(text: str) -> None:
    """Use Windows Unicode keyboard events without changing the local clipboard."""
    if not text:
        return
    from ctypes import wintypes

    class KeyboardInput(ctypes.Structure):
        _fields_ = [
            ("wVk", wintypes.WORD),
            ("wScan", wintypes.WORD),
            ("dwFlags", wintypes.DWORD),
            ("time", wintypes.DWORD),
            ("dwExtraInfo", wintypes.WPARAM),
        ]

    class MouseInput(ctypes.Structure):
        _fields_ = [
            ("dx", wintypes.LONG), ("dy", wintypes.LONG), ("mouseData", wintypes.DWORD),
            ("dwFlags", wintypes.DWORD), ("time", wintypes.DWORD), ("dwExtraInfo", wintypes.WPARAM),
        ]

    class InputUnion(ctypes.Union):
        """SendInput requires the full native union size, even for keyboard-only events."""

        _fields_ = [("ki", KeyboardInput), ("mi", MouseInput)]

    class Input(ctypes.Structure):
        _anonymous_ = ("value",)
        _fields_ = [("type", wintypes.DWORD), ("value", InputUnion)]

    events: list[Input] = []
    for character in text:
        codepoint = ord(character)
        if codepoint <= 0xFFFF:
            units = [codepoint]
        else:
            scalar = codepoint - 0x10000
            units = [0xD800 + (scalar >> 10), 0xDC00 + (scalar & 0x3FF)]
        for unit in units:
            for flags in (_KEYEVENTF_UNICODE, _KEYEVENTF_UNICODE | _KEYEVENTF_KEYUP):
                events.append(Input(type=_INPUT_KEYBOARD, ki=KeyboardInput(0, unit, flags, 0, 0)))
    inputs = (Input * len(events))(*events)
    send_input = ctypes.windll.user32.SendInput
    send_input.argtypes = [wintypes.UINT, ctypes.POINTER(Input), ctypes.c_int]
    send_input.restype = wintypes.UINT
    sent = send_input(len(inputs), inputs, ctypes.sizeof(Input))
    if sent != len(inputs):
        raise OSError("Windows did not accept all remote keyboard input events")


def _windows_desktop_locked() -> bool:
    """Treat a missing/non-default input desktop as locked; fail closed."""
    if platform.system() != "Windows":
        return True
    from ctypes import wintypes

    user32 = ctypes.windll.user32
    user32.OpenInputDesktop.restype = wintypes.HANDLE
    user32.OpenInputDesktop.argtypes = [wintypes.DWORD, wintypes.BOOL, wintypes.DWORD]
    user32.GetUserObjectInformationW.restype = wintypes.BOOL
    user32.GetUserObjectInformationW.argtypes = [
        wintypes.HANDLE,
        wintypes.INT,
        wintypes.LPVOID,
        wintypes.DWORD,
        ctypes.POINTER(wintypes.DWORD),
    ]
    user32.CloseDesktop.restype = wintypes.BOOL
    user32.CloseDesktop.argtypes = [wintypes.HANDLE]
    desktop = user32.OpenInputDesktop(0, False, _DESKTOP_READOBJECTS)
    if not desktop:
        return True
    try:
        name = ctypes.create_unicode_buffer(256)
        needed = wintypes.DWORD()
        ok = user32.GetUserObjectInformationW(desktop, _UOI_NAME, name, ctypes.sizeof(name), ctypes.byref(needed))
        return not ok or name.value.casefold() != "default"
    finally:
        user32.CloseDesktop(desktop)
