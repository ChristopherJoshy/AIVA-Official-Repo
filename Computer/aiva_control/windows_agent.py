"""Private Windows desktop entry point. The public API and CLI remain independent."""

import asyncio
import ipaddress
import json
import os
import socket
import subprocess
import sys
import threading
from contextlib import ExitStack, redirect_stdout
from dataclasses import replace
from pathlib import Path
from tempfile import TemporaryDirectory

import uvicorn
from cryptography import x509

from aiva_control.app import create_app
from aiva_control.certificates import create_local_certificate, refresh_server_certificate
from aiva_control.config import Settings, instance_dir
from aiva_control.network import preferred_local_address


def preferences(settings: Settings, changes: dict | None = None) -> Settings:
    preferences_path = settings.data_dir / 'windows.json'
    if changes is not None:
        values = changes
    elif preferences_path.exists():
        values = json.loads(preferences_path.read_text('utf-8'))
    else:
        values = {}
    name = values.get('name', settings.agent_name).strip()
    port = int(values.get('port', settings.port))
    roots = tuple(Path(p).expanduser() for p in values.get('roots', settings.allowed_roots))
    if not name or len(name) > 64 or not name.isprintable():
        raise ValueError('Choose a display name between 1 and 64 characters.')
    if not 1 <= port <= 65535:
        raise ValueError('Select a port between 1 and 65535.')
    if changes is not None:
        if any(not root.is_absolute() or not root.is_dir() for root in roots):
            raise ValueError('Choose existing folders using their full paths.')
        if any(root.resolve().is_relative_to(settings.data_dir.resolve()) for root in roots):
            raise ValueError('The private AIVA data folder cannot be shared.')
        preferences_path.parent.mkdir(parents=True, exist_ok=True)
        with TemporaryDirectory(dir=preferences_path.parent) as temp:
            draft = Path(temp) / preferences_path.name
            draft.write_text(json.dumps({'name': name, 'port': port, 'roots': list(map(str, roots))}), 'utf-8')
            draft.replace(preferences_path)
    return replace(settings, agent_name=name, port=port, allowed_roots=roots)


def private_address() -> str:
    address = preferred_local_address()
    if not address:
        raise ValueError('No private network address was found. Connect to trusted Wi-Fi.')
    ip = ipaddress.IPv4Address(address)
    powershell = Path(os.environ['SystemRoot']) / 'System32/WindowsPowerShell/v1.0/powershell.exe'
    check = (f"$nic = Get-NetIPAddress -AddressFamily IPv4 -IPAddress '{ip}' -ErrorAction Stop; "
             "$profile = Get-NetConnectionProfile -InterfaceIndex $nic.InterfaceIndex -ErrorAction Stop; "
             "if (@($profile).Count -ne 1 -or $profile.NetworkCategory -ne 'Private') { exit 1 }")
    result = subprocess.run([powershell, '-NoProfile', '-NonInteractive', '-Command', check],
                            capture_output=True, timeout=15, creationflags=subprocess.CREATE_NO_WINDOW)
    if result.returncode:
        raise ValueError('Wi-Fi sharing requires a trusted Windows Private network.')
    return str(ip)


def connection(settings: Settings, lan: bool) -> Settings:
    if not lan:
        return replace(settings, host='127.0.0.1', tls_cert=None, tls_key=None, secure_cookie=False)
    address = private_address()
    tls = settings.data_dir / 'tls'
    if not all((tls / filename).is_file() for filename in ('server.pem', 'server.key', 'local-ca.pem')):
        raise ValueError('Set up HTTPS in Settings first. Restore incomplete certificate sets from backup.')
    cert = x509.load_pem_x509_certificate((tls / 'server.pem').read_bytes())
    names = cert.extensions.get_extension_for_class(x509.SubjectAlternativeName).value
    if ipaddress.ip_address(address) not in names.get_values_for_type(x509.IPAddress):
        raise ValueError('The address has changed. Refresh the server certificate in Settings.')
    return replace(settings, host=address, tls_cert=tls / 'server.pem', tls_key=tls / 'server.key', secure_cookie=True)


def describe(settings: Settings) -> dict:
    ca_path = settings.data_dir / 'tls/local-ca.pem'
    return {'name': settings.agent_name, 'port': settings.port, 'roots': list(map(str, settings.allowed_roots)),
            'ca': str(ca_path) if ca_path.is_file() else None,
            'url': f'{settings.scheme}://{settings.host}:{settings.port}'}


async def serve(settings: Settings, output) -> None:
    """Bind before announcing readiness. The lifetime of stdin belongs to the Flutter parent."""
    with ExitStack() as stack:
        listeners = []
        for address in dict.fromkeys(['127.0.0.1', settings.host]):
            listener = stack.enter_context(socket.socket())
            if os.name == 'nt':
                listener.setsockopt(socket.SOL_SOCKET, socket.SO_EXCLUSIVEADDRUSE, 1)
            elif sys.platform == 'linux':
                listener.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
            try:
                listener.bind((address, settings.port))
            except OSError as error:
                raise ValueError(f'Cannot use port {settings.port}. Close the other agent or change the port.') from error
            listeners.append(listener)
        app = create_app(settings)
        server = uvicorn.Server(uvicorn.Config(
            app, proxy_headers=False, access_log=False, server_header=False, ws='none',
            ssl_certfile=str(settings.tls_cert) if settings.tls_cert else None,
            ssl_keyfile=str(settings.tls_key) if settings.tls_key else None,
        ))

        def wait_for_parent() -> None:
            try:
                sys.stdin.buffer.readline()
            finally:
                server.should_exit = True

        threading.Thread(target=wait_for_parent, daemon=True).start()
        task = asyncio.create_task(server.serve(sockets=listeners))
        while not server.started and not task.done():
            await asyncio.sleep(0.025)
        if server.started:
            print(json.dumps({**describe(settings), 'id': app.state.device_id}), file=output, flush=True)
        await task


def main() -> None:
    command = sys.argv[1] if len(sys.argv) == 2 else 'local'
    settings = Settings.from_env()
    settings = replace(settings, data_dir=instance_dir(settings.data_dir))
    if command == 'save':
        settings = preferences(settings, json.loads(sys.stdin.buffer.readline()))
    else:
        settings = preferences(settings)
    if command in ('local', 'lan'):
        output = sys.stdout
        with redirect_stdout(sys.stderr):
            asyncio.run(serve(connection(settings, command == 'lan'), output))
        return
    if command == 'create':
        create_local_certificate(settings.data_dir)
    elif command == 'refresh':
        refresh_server_certificate(settings.data_dir)
    elif command == 'folder':
        from tkinter import Tk, filedialog
        window = Tk()
        window.withdraw()
        window.attributes('-topmost', True)
        folder = filedialog.askdirectory(parent=window, title='Choose a read-only folder', mustexist=True)
        window.destroy()
        print(json.dumps({'path': str(Path(folder)) if folder else None}))
        return
    elif command not in ('settings', 'save'):
        raise ValueError('Unknown desktop command.')
    print(json.dumps(describe(settings)))


if __name__ == '__main__':
    try:
        main()
    except (OSError, ValueError, RuntimeError, subprocess.TimeoutExpired) as error:
        print(json.dumps({'error': str(error)}), flush=True)
        raise SystemExit(1) from None
