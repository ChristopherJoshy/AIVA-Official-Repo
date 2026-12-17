import asyncio
import ctypes
import sys
import threading
from types import SimpleNamespace
from unittest.mock import Mock

import pytest

from aiva_control.desktop import DesktopService, _send_unicode_text
from aiva_control.models import DesktopInput
from aiva_control.storage import Principal


@pytest.mark.parametrize("stop_action", ["local_stop", "revoke"])
def test_stopping_pending_screen_request_prevents_late_approval(stop_action: str) -> None:
    prompt_open = threading.Event()
    approval = threading.Event()

    class DelayedApproval(DesktopService):
        def _request_local_consent(self, controller_name: str, enable_control: bool) -> bool:
            prompt_open.set()
            return approval.wait(3)

    async def run() -> None:
        desktop = DelayedApproval()
        phone = Principal("test-phone", "Test phone", frozenset({"screen.view"}), 0)
        request = asyncio.create_task(desktop.start(phone, enable_control=False))
        try:
            assert await asyncio.to_thread(prompt_open.wait, 3)
            assert await desktop.approval_pending()
            if stop_action == "local_stop":
                assert await desktop.stop_all()
            else:
                await desktop.revoke_device(phone.device_id)
        finally:
            approval.set()
        with pytest.raises(RuntimeError, match="stopped before approval"):
            await request
        assert await desktop.status() is None

    asyncio.run(run())


def test_expiry_and_lock_cancel_an_existing_control_session(monkeypatch):
    async def run():
        service = DesktopService(ttl_seconds=1)
        phone = Principal("phone", "Test", frozenset({"screen.view", "screen.control"}), 0)
        monkeypatch.setattr(service, "_request_local_consent", lambda *args: True)
        monkeypatch.setattr("aiva_control.desktop.platform.system", lambda: "Windows")
        monkeypatch.setattr("aiva_control.desktop._windows_desktop_locked", lambda: True)
        clock = SimpleNamespace(time=lambda: 100)
        monkeypatch.setattr("aiva_control.desktop.time", clock)
        expired = await service.start(phone, enable_control=True)
        clock.time = lambda: 102
        assert await service.active_for(phone, expired.session_id) is None
        active = await service.start(phone, enable_control=True)
        watcher = asyncio.create_task(service.watch_windows_desktop())
        try:
            await asyncio.sleep(0)
            assert await service.status() is None
            with pytest.raises(RuntimeError, match="not active"):
                await service.apply_active_input(DesktopInput(action="type", text=""), active)
        finally:
            watcher.cancel()
            with pytest.raises(asyncio.CancelledError):
                await watcher

    asyncio.run(run())


@pytest.mark.skipif(sys.platform != "win32", reason="Windows INPUT ABI")
def test_unicode_input_has_native_size_and_utf16_event_pairs(monkeypatch):
    send = Mock(return_value=6)
    monkeypatch.setattr(ctypes, "windll", SimpleNamespace(user32=SimpleNamespace(SendInput=send)))
    _send_unicode_text("A\U0001F600")
    count, events, size = send.call_args.args
    assert size == (40 if ctypes.sizeof(ctypes.c_void_p) == 8 else 28)
    assert count == len(events) == 6
    assert [(e.type, e.ki.wScan, e.ki.dwFlags) for e in events] == [
        (1, unit, flags) for unit in (65, 0xD83D, 0xDE00) for flags in (4, 6)
    ]


def test_consent_deadline_cannot_be_extended_by_a_stuck_dialog(monkeypatch):
    async def run():
        service = DesktopService(consent_timeout_seconds=0.05)
        phone = Principal("phone", "Test", frozenset({"screen.view"}), 0)
        release = threading.Event()
        monkeypatch.setattr(service, "_request_local_consent", lambda *args: release.wait(2))
        try:
            with pytest.raises(PermissionError, match="timed out"):
                await service.start(phone, enable_control=False)
        finally:
            release.set()
        assert not await service.approval_pending()
        assert await service.status() is None

    asyncio.run(run())
