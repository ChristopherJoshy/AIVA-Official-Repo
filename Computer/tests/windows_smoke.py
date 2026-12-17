"""Exercise the release window and its child without sharing the machine on the LAN."""

import ctypes
import os
import socket
import subprocess
import sys
import tempfile
import time
from ctypes import wintypes
from pathlib import Path

import httpx
import psutil


def run(executable: Path) -> None:
    user32 = ctypes.windll.user32
    user32.FindWindowW.restype = wintypes.HWND
    user32.FindWindowW.argtypes = [wintypes.LPCWSTR, wintypes.LPCWSTR]
    user32.GetWindowThreadProcessId.argtypes = [wintypes.HWND, ctypes.POINTER(wintypes.DWORD)]
    user32.PostMessageW.argtypes = [wintypes.HWND, wintypes.UINT, wintypes.WPARAM, wintypes.LPARAM]
    title = 'AivaConnectDesktop'
    if user32.FindWindowW(title, None):
        raise RuntimeError('Close the existing AIVA window before this test.')
    with tempfile.TemporaryDirectory() as data, httpx.Client(trust_env=False, timeout=2) as client:
        with socket.socket() as listener:
            listener.bind(('127.0.0.1', 0))
            port = listener.getsockname()[1]
        env = dict(os.environ, AIVA_DATA_DIR=data, AIVA_DEVICE_NAME='Desktop test', AIVA_PORT=str(port), AIVA_ALLOWED_ROOTS='')
        base = f'http://127.0.0.1:{port}/api/v1/'
        process = subprocess.Popen([executable.resolve()], cwd=data, env=env)
        try:
            deadline = time.monotonic() + 30
            while time.monotonic() < deadline:
                if process.poll() is not None:
                    raise RuntimeError(f'Window exited before startup: {process.returncode}')
                window = user32.FindWindowW(title, None)
                if window:
                    try:
                        health = client.get(base + 'health').raise_for_status().json()
                        break
                    except (httpx.ConnectError, httpx.ConnectTimeout):
                        pass
                time.sleep(0.15)
            else:
                raise TimeoutError('No healthy child agent for the Flutter window')
            owner = wintypes.DWORD()
            user32.GetWindowThreadProcessId(window, ctypes.byref(owner))
            assert owner.value == process.pid and health['device_name'] == 'Desktop test'
            assert client.get(base + 'local/pairing').json() == {'pending': None, 'controllers': []}
            assert client.get(base + 'local/desktop/status').json() == {'active': False}
            second = subprocess.run([executable.resolve()], env=env, cwd=data, timeout=8)
            assert second.returncode == 0
            agents = [p for p in psutil.Process(process.pid).children() if p.name().lower() == 'aivaagent.exe']
            assert len(agents) == 1
            assert user32.PostMessageW(window, 0x0010, 0, 0)
            assert process.wait(timeout=12) == 0
            agents[0].wait(timeout=8)
            with socket.socket() as probe:
                assert probe.connect_ex(('127.0.0.1', port)) != 0
            print('Windows smoke passed: Flutter window, local agent, single instance, shutdown and port release.')
        finally:
            if process.poll() is None:
                process.kill()
                process.wait(timeout=8)


if __name__ == '__main__':
    run(Path(sys.argv[1] if len(sys.argv) > 1 else 'dist/AIVA/AIVA.exe'))
