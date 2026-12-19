"""Restart the packaged window on the same loopback port with a saved test controller."""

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


def pair_controller(monitor: httpx.Client, phone: httpx.Client, origin: str) -> str:
    headers = {'Origin': origin, 'X-AIVA-Local': '1'}
    code = monitor.post('local/pairing/code', headers=headers).raise_for_status().json()['code']
    request = {'code': code, 'controller_name': 'Restart test', 'permissions': ['system.read']}
    ticket = phone.post('pair', json=request).raise_for_status().json()['ticket']
    pending = monitor.get('local/pairing').raise_for_status().json()['pending']
    assert pending['name'] == request['controller_name'] and pending['permissions'] == request['permissions']
    decision = f"local/pairing/{pending['id']}/decision"
    monitor.post(decision, headers=headers, json={'approve': True}).raise_for_status()
    claim = phone.post('pair/claim', json={'ticket': ticket}).raise_for_status().json()
    return claim['controller']['id']


def run(executable: Path) -> None:
    user32 = ctypes.windll.user32
    user32.FindWindowW.restype = wintypes.HWND
    user32.FindWindowW.argtypes = [wintypes.LPCWSTR, wintypes.LPCWSTR]
    user32.GetWindowThreadProcessId.argtypes = [wintypes.HWND, ctypes.POINTER(wintypes.DWORD)]
    user32.PostMessageW.argtypes = [wintypes.HWND, wintypes.UINT, wintypes.WPARAM, wintypes.LPARAM]
    window_class = 'AivaConnectDesktop'
    if user32.FindWindowW(window_class, None):
        raise RuntimeError('Close the existing AIVA window before this test.')

    def wait_ready(process, monitor, port):
        deadline = time.monotonic() + 30
        while time.monotonic() < deadline:
            if process.poll() is not None:
                raise RuntimeError(f'Window exited before startup: {process.returncode}')
            window = user32.FindWindowW(window_class, None)
            if window:
                try:
                    health = monitor.get('health').raise_for_status().json()
                    break
                except (httpx.ConnectError, httpx.ConnectTimeout):
                    pass
            time.sleep(0.15)
        else:
            raise TimeoutError(f'No healthy child agent on port {port}')
        owner = wintypes.DWORD()
        user32.GetWindowThreadProcessId(window, ctypes.byref(owner))
        assert owner.value == process.pid and health['device_name'] == 'Desktop test'
        agents = [p for p in psutil.Process(process.pid).children() if p.name().lower() == 'aivaagent.exe']
        assert len(agents) == 1
        listeners = [c.laddr for c in agents[0].net_connections('tcp') if c.status == psutil.CONN_LISTEN]
        assert listeners == [('127.0.0.1', port)], listeners
        assert monitor.get('local/desktop/status').raise_for_status().json() == {'active': False}
        return window, agents[0], health['device_id']

    def close_window(process, window):
        owner = wintypes.DWORD()
        user32.GetWindowThreadProcessId(window, ctypes.byref(owner))
        if process.poll() is not None or owner.value != process.pid:
            raise RuntimeError('Test window ownership changed before close.')
        if not user32.PostMessageW(window, 0x0010, 0, 0):
            raise ctypes.WinError()
        if process.wait(timeout=12) != 0:
            raise RuntimeError(f'Window exited with code {process.returncode}')

    with tempfile.TemporaryDirectory() as data:
        with socket.socket() as listener:
            listener.bind(('127.0.0.1', 0))
            port = listener.getsockname()[1]
        env = {key: value for key, value in os.environ.items() if not key.startswith('AIVA_')}
        env.update(AIVA_DATA_DIR=data, AIVA_DEVICE_NAME='Desktop test', AIVA_PORT=str(port), AIVA_ALLOWED_ROOTS='')
        origin = f'http://127.0.0.1:{port}'
        base = origin + '/api/v1/'
        command = [executable.resolve()]
        with (httpx.Client(base_url=base, trust_env=False, timeout=2) as monitor,
              httpx.Client(base_url=base, trust_env=False, timeout=5) as phone):
            process = subprocess.Popen(command, cwd=data, env=env)
            try:
                window, agent, device_id = wait_ready(process, monitor, port)
                assert monitor.get('local/pairing').json() == {'pending': None, 'controllers': []}
                subprocess.run(command, env=env, cwd=data, timeout=8, check=True)
                children = psutil.Process(process.pid).children()
                assert [p for p in children if p.name().lower() == 'aivaagent.exe'] == [agent]
                controller_id = pair_controller(monitor, phone, origin)
                assert phone.get('me').raise_for_status().json()['id'] == controller_id
                assert phone.get('system').status_code == 200

                close_window(process, window)
                process = subprocess.Popen(command, cwd=data, env=env)
                agent.wait(timeout=8)
                window, agent, restarted_id = wait_ready(process, monitor, port)
                assert restarted_id == device_id
                state = monitor.get('local/pairing').raise_for_status().json()
                assert state['pending'] is None
                assert [c['id'] for c in state['controllers']] == [controller_id]
                assert state['controllers'][0]['permissions'] == ['system.read']
                assert monitor.get('system').status_code == 401
                assert phone.get('me').raise_for_status().json()['id'] == controller_id
                assert phone.get('system').status_code == 200

                close_window(process, window)
                agent.wait(timeout=8)
                with socket.socket() as probe:
                    assert probe.connect_ex(('127.0.0.1', port)) != 0
                print('Windows smoke passed: single instance, immediate local restart, saved pairing and port release.')
            finally:
                if process.poll() is None:
                    process.kill()
                    process.wait(timeout=8)


if __name__ == '__main__':
    run(Path(sys.argv[1] if len(sys.argv) > 1 else 'dist/AIVA/AIVA.exe'))
