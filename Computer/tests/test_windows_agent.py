import json
import os
import socket
import subprocess
import sys

import httpx
import pytest

from aiva_control import windows_agent
from aiva_control.config import Settings
from aiva_control.certificates import create_local_certificate


def test_desktop_launch_preserves_pairing_and_stops_with_parent(tmp_path):
    with socket.socket() as listener:
        listener.bind(('127.0.0.1', 0))
        port = listener.getsockname()[1]
    env = dict(os.environ, AIVA_DATA_DIR=str(tmp_path / 'instance'), AIVA_PORT=str(port), AIVA_HOST='0.0.0.0')
    executable = os.getenv('AIVA_TEST_AGENT')
    command = [executable] if executable else [sys.executable, '-m', 'aiva_control.windows_agent']
    root = tmp_path / 'Shared folder'
    root.mkdir()
    changes = {'name': 'Test computer', 'roots': [str(root)], 'port': port}
    subprocess.run([*command, 'save'], env=env, input=json.dumps(changes).encode(), check=True, timeout=15)
    url = f'http://127.0.0.1:{port}'
    local = {'Origin': url, 'X-AIVA-Local': '1'}
    with httpx.Client(base_url=url + '/api/v1/', trust_env=False) as client:
        for launch in range(2):
            with subprocess.Popen([*command, 'local'], env=env, stdin=subprocess.PIPE, stdout=subprocess.PIPE) as process:
                try:
                    ready = json.loads(process.stdout.readline())
                    assert 'error' not in ready, ready.get('error')
                    assert ready['url'] == url and ready['roots'] == changes['roots']
                    assert client.get('health').json()['device_id'] == ready['id']
                    assert client.post('local/pairing/code').status_code == 403
                    if launch == 0:
                        conflict = subprocess.run([*command, 'local'], env=env, capture_output=True, timeout=15)
                        assert conflict.returncode and 'port' in json.loads(conflict.stdout)['error']
                        code = client.post('local/pairing/code', headers=local).json()['code']
                        ticket = client.post('pair', json={'code': code, 'controller_name': 'Test phone'}).json()['ticket']
                        request = client.get('local/pairing').json()['pending']
                        decision = f"local/pairing/{request['id']}/decision"
                        assert client.post(decision, json={'approve': True}, headers=local).status_code == 204
                        assert client.post('pair/claim', json={'ticket': ticket}).status_code == 200
                    assert client.get('files/roots').json()['roots'][0]['name'] == root.name
                    assert client.get('me').json()['name'] == 'Test phone'
                finally:
                    process.stdin.close()
                    try:
                        exit_code = process.wait(timeout=12)
                    finally:
                        if process.poll() is None:
                            process.kill()
                assert exit_code == 0
        with pytest.raises(httpx.ConnectError):
            client.get('health')


def test_desktop_rejects_sharing_its_own_data(tmp_path):
    private = tmp_path / 'instance'
    tls = private / 'tls'
    tls.mkdir(parents=True)
    for folder in (private, tls):
        with pytest.raises(ValueError, match='private AIVA data'):
            windows_agent.preferences(Settings(private, (), 'Test'), {'roots': [str(folder)]})
    assert not (private / 'windows.json').exists()


def test_desktop_requires_private_network_and_current_certificate(tmp_path, monkeypatch):
    settings = Settings(tmp_path, (), 'Test')
    monkeypatch.setattr(windows_agent, 'preferred_local_address', lambda: '192.168.10.1')
    if sys.platform == 'win32':
        with monkeypatch.context() as profile:
            profile.setattr(subprocess, 'run', lambda *a, **kw: subprocess.CompletedProcess([], 1))
            with pytest.raises(ValueError, match='Private network'):
                windows_agent.connection(settings, True)
    monkeypatch.setattr(windows_agent, 'private_address', lambda: '192.168.10.1')
    with pytest.raises(ValueError, match='HTTPS'):
        windows_agent.connection(settings, True)
    monkeypatch.setattr('aiva_control.certificates.local_addresses', lambda: [{'address': '192.168.10.1'}])
    create_local_certificate(tmp_path)
    lan = windows_agent.connection(settings, True)
    assert lan.host == '192.168.10.1' and lan.secure_cookie and lan.scheme == 'https'
    monkeypatch.setattr(windows_agent, 'private_address', lambda: '192.168.10.2')
    with pytest.raises(ValueError, match='address has changed'):
        windows_agent.connection(settings, True)
