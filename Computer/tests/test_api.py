import time
from dataclasses import replace
from pathlib import Path

import pytest

from fastapi.testclient import TestClient

from aiva_control.app import create_app
from aiva_control.certificates import create_local_certificate
from aiva_control.config import Settings
from aiva_control.desktop import ActiveDesktopSession, DesktopService

LOCAL_URL = "http://127.0.0.1"
LOCAL_CLIENT = ("127.0.0.1", 12345)
LOCAL_HEADERS = {"Origin": LOCAL_URL, "X-AIVA-Local": "1"}


class NoNetworkDiscovery:
    available = False

    def start(self) -> None:
        pass

    def stop(self) -> None:
        pass

    def snapshot(self):
        return []


class LocalApprovalDesktop(DesktopService):
    def __init__(self) -> None:
        super().__init__(ttl_seconds=120)
        self.input_commands = []

    def _request_local_consent(self, controller_name: str, enable_control: bool) -> bool:
        return True

    async def capture_jpeg(self):
        return b"jpeg-test", 1920, 1080, 1280, 720

    async def apply_input(self, command, session: ActiveDesktopSession) -> None:
        self.input_commands.append(command)


def make_app(tmp_path: Path, approved_root: Path, desktop=None):
    settings = Settings(
        data_dir=tmp_path / "aiva-data",
        allowed_roots=(approved_root,),
        agent_name="AIVA Test PC",
    )
    return create_app(settings, desktop=desktop, discovery=NoNetworkDiscovery())


def pair(client: TestClient, app, permissions=None):
    with TestClient(app, base_url=LOCAL_URL, client=LOCAL_CLIENT) as local:
        code = local.post("/api/v1/local/pairing/code", headers=LOCAL_HEADERS).json()["code"]
        response = client.post(
            "/api/v1/pair",
            json={"code": code, "controller_name": "Test phone", "permissions": permissions or ["system.read", "files.read"]},
        )
        assert response.status_code == 202
        assert "set-cookie" not in response.headers
        ticket = {"ticket": response.json()["ticket"]}
        assert client.post("/api/v1/pair/claim", json=ticket).status_code == 202
        assert client.get("/api/v1/me").status_code == 401
        pending = local.get("/api/v1/local/pairing").json()["pending"]
        assert "ticket" not in pending
        assert local.post(
            f"/api/v1/local/pairing/{pending['id']}/decision", json={"approve": True}, headers=LOCAL_HEADERS,
        ).status_code == 204
    response = client.post(
        "/api/v1/pair/claim", json=ticket,
    )
    assert response.status_code == 200, response.text
    assert "httponly" in response.headers.get("set-cookie", "").lower()
    return response.json()


def test_pairing_and_read_only_file_api(tmp_path: Path, approved_root: Path) -> None:
    app = make_app(tmp_path, approved_root)
    with TestClient(app) as client:
        home = client.get("/")
        assert home.status_code == 200
        assert "Nearby devices" in home.text
        assert "one-time code" in home.text
        assert "Connection" in home.text
        assert "Install AIVA" in home.text
        worker = client.get("/static/sw.js")
        assert worker.status_code == 200
        assert worker.headers["service-worker-allowed"] == "/"
        assert client.get("/static/icons/aiva-maskable-512.png").status_code == 200
        assert client.get("/api/v1/system").status_code == 401
        result = pair(client, app)
        assert result["paired"] is True
        assert "pair.manage" not in result["permissions"]
        assert "token" not in result
        assert client.get("/api/v1/me").json()["name"] == "Test phone"

        listing = client.get("/api/v1/files", params={"root_id": "root-1"})
        assert listing.status_code == 200
        assert {item["name"] for item in listing.json()["entries"]} == {"notes.txt", "photos"}
        download = client.get("/api/v1/files/download", params={"root_id": "root-1", "path": "notes.txt"})
        assert download.status_code == 200
        assert download.content == b"AIVA test file"
        traversal = client.get("/api/v1/files", params={"root_id": "root-1", "path": "../outside"})
        assert traversal.status_code == 404
        assert client.post("/api/v1/files", json={}).status_code == 405


def test_permissions_are_enforced_and_pairing_code_is_consumed(tmp_path: Path, approved_root: Path) -> None:
    app = make_app(tmp_path, approved_root)
    with TestClient(app) as client:
        pair(client, app, ["system.read"])
        assert client.get("/api/v1/system").status_code == 200
        assert client.get("/api/v1/files/roots").status_code == 403
        reused = client.post(
            "/api/v1/pair",
            json={"code": "00000000", "controller_name": "Second phone", "permissions": ["system.read"]},
        )
        assert reused.status_code in {401, 410}


def test_approved_desktop_session_is_scoped_to_controller(tmp_path: Path, approved_root: Path) -> None:
    desktop = LocalApprovalDesktop()
    app = make_app(tmp_path, approved_root, desktop=desktop)
    with TestClient(app) as client:
        pair(client, app, ["system.read", "screen.view", "screen.control"])
        started = client.post("/api/v1/desktop/session", json={"enable_control": True})
        assert started.status_code == 200, started.text
        session_id = started.json()["session_id"]

        snapshot = client.get("/api/v1/desktop/snapshot", params={"session_id": session_id})
        assert snapshot.status_code == 200
        assert snapshot.content == b"jpeg-test"
        assert snapshot.headers["x-aiva-screen-width"] == "1920"

        input_result = client.post(
            "/api/v1/desktop/input",
            params={"session_id": session_id},
            json={"action": "click", "x": 0.5, "y": 0.5},
        )
        assert input_result.status_code == 200
        assert len(desktop.input_commands) == 1

        assert client.delete("/api/v1/desktop/session").status_code == 204
        assert client.get("/api/v1/desktop/snapshot", params={"session_id": session_id}).status_code == 409
        controller_id = client.get("/api/v1/me").json()["id"]
        with TestClient(app, base_url=LOCAL_URL, client=LOCAL_CLIENT) as local:
            assert local.delete(
                f"/api/v1/local/controllers/{controller_id}",
                headers=LOCAL_HEADERS,
            ).status_code == 204
        assert client.get("/api/v1/me").status_code == 401


def test_discovery_fallback_uses_explicit_listener(tmp_path, monkeypatch):
    monkeypatch.setattr('aiva_control.app.preferred_local_address', lambda: '192.168.1.2')
    cert, key, _ = create_local_certificate(tmp_path)
    settings = Settings(tmp_path, (), 'Test', host='192.168.5.9', tls_cert=cert, tls_key=key, secure_cookie=True)
    with TestClient(create_app(settings, discovery=NoNetworkDiscovery())) as client:
        result = client.get('/api/v1/devices/discover').json()
        assert not result['discovery_available']
        device, = result['devices']
        assert device['addresses'] == [settings.host]
        assert device['url'] == f'https://{settings.host}:{settings.port}'


def test_shared_parent_excludes_instance_and_nested_roots(approved_root):
    data = approved_root / 'instance'
    tls = data / 'tls'
    tls.mkdir(parents=True)
    (tls / 'server.key').write_bytes(b'test fixture')
    settings = Settings(data, (approved_root, data, tls), 'Test PC')
    app = create_app(settings, discovery=NoNetworkDiscovery())
    with TestClient(app) as client:
        pair(client, app, ['files.read'])
        roots = client.get('/api/v1/files/roots').json()['roots']
        assert [item['id'] for item in roots] == ['root-1']
        files = app.state.files
        assert {item['name'] for item in files.browse('root-1')['entries']} == {'photos', 'notes.txt'}
        for path in ['instance/controllers.sqlite3', 'instance/device-id', 'instance/tls/server.key']:
            result = client.get('/api/v1/files/download', params={'root_id': 'root-1', 'path': path})
            assert result.status_code == 404
        assert files.resolve_download('root-1', 'notes.txt') == approved_root / 'notes.txt'


def test_restart_retains_controller_but_not_view_session(tmp_path, approved_root):
    app = make_app(tmp_path, approved_root, LocalApprovalDesktop())
    with TestClient(app) as client:
        paired = pair(client, app, ["system.read", "screen.view"])
        session = client.post("/api/v1/desktop/session", json={"enable_control": False}).raise_for_status().json()
        assert session["control_enabled"] is False
        params = {"session_id": session["session_id"]}
        assert client.get("/api/v1/desktop/snapshot", params=params).content == b"jpeg-test"
        cookies = client.cookies

    restarted = make_app(tmp_path, approved_root, LocalApprovalDesktop())
    with TestClient(restarted, cookies=cookies) as client:
        assert client.get("/api/v1/me").json()["id"] == paired["controller"]["id"]
        assert client.get("/api/v1/system").status_code == 200
        rejected = client.get("/api/v1/desktop/snapshot", params=params)
        assert rejected.status_code == 409
        assert rejected.json()["detail"] == "Start an approved screen session first"


def test_desktop_session_reports_remaining_seconds(tmp_path, approved_root):
    desktop = LocalApprovalDesktop()
    app = make_app(tmp_path, approved_root, desktop)
    with TestClient(app) as client:
        pair(client, app, ["screen.view"])
        started = client.post("/api/v1/desktop/session", json={"enable_control": False}).raise_for_status().json()
        assert started["expires_at"] > time.time()
        assert desktop.ttl_seconds - 1 <= started["expires_in_seconds"] <= desktop.ttl_seconds
        remaining_expiry = time.time() + 42
        desktop._active = replace(desktop._active, expires_at=remaining_expiry)
        resumed = client.post("/api/v1/desktop/session", json={"enable_control": False}).raise_for_status().json()
        assert resumed["session_id"] == started["session_id"]
        assert resumed["expires_at"] == remaining_expiry
        assert 41 <= resumed["expires_in_seconds"] <= 42


def test_lan_binding_requires_tls(tmp_path: Path, approved_root: Path) -> None:
    settings = Settings(
        data_dir=tmp_path / "aiva-data",
        allowed_roots=(approved_root,),
        agent_name="AIVA Test PC",
        host="0.0.0.0",
    )
    with pytest.raises(ValueError, match="requires a TLS"):
        create_app(settings)


def test_view_only_session_and_cross_controller_isolation(tmp_path, approved_root):
    desktop = LocalApprovalDesktop()
    app = make_app(tmp_path, approved_root, desktop)
    with TestClient(app) as client:
        store = app.state.store
        _, first = store.create_controller("Viewer", {"screen.view"})
        _, second = store.create_controller("Other", {"screen.view", "screen.control"})
        client.headers["Authorization"] = f"Bearer {first}"
        assert client.post("/api/v1/desktop/session", json={"enable_control": True}).status_code == 403
        sid = client.post("/api/v1/desktop/session", json={}).json()["session_id"]
        params = {"session_id": sid}
        assert client.post("/api/v1/desktop/input", params=params, json={"action": "key", "key": "enter"}).status_code == 403
        client.headers["Authorization"] = f"Bearer {second}"
        assert client.get("/api/v1/desktop/snapshot", params=params).status_code == 409
        assert client.delete("/api/v1/desktop/session", params=params).status_code == 204
        assert client.post("/api/v1/desktop/session", json={}).status_code == 409
        client.headers["Authorization"] = f"Bearer {first}"
        assert client.get("/api/v1/desktop/snapshot", params={"session_id": "é"}).status_code == 409
        assert client.get("/api/v1/desktop/snapshot", params=params).status_code == 200
        assert client.delete("/api/v1/me").status_code == 204
        client.headers["Authorization"] = f"Bearer {second}"
        assert client.post("/api/v1/desktop/session", json={}).status_code == 200
        assert not desktop.input_commands


@pytest.mark.parametrize("name", ["phone\nextra", "phone\x00hidden", "phone\u202ename"])
def test_controller_display_name_is_one_line(tmp_path, approved_root, name):
    with TestClient(make_app(tmp_path, approved_root)) as client:
        assert client.post("/api/v1/pair", json={"code": "00000000", "controller_name": name}).status_code == 422


def test_local_session_monitor_is_loopback_only(tmp_path: Path, approved_root: Path) -> None:
    app = make_app(tmp_path, approved_root)
    with TestClient(app) as network_client:
        assert network_client.get("/host").status_code == 404
        assert network_client.get("/api/v1/local/desktop/status").status_code == 404

    with TestClient(app, base_url=LOCAL_URL, client=LOCAL_CLIENT) as local_client:
        assert local_client.get("/host").status_code == 200
        assert local_client.get("/host", headers={"Host": "unrelated.example"}).status_code == 404
        assert local_client.get("/api/v1/local/desktop/status").json() == {"active": False}
        assert local_client.post("/api/v1/local/desktop/stop").status_code == 403
        assert local_client.post(
            "/api/v1/local/desktop/stop", headers={"Origin": "https://unrelated.example", "X-AIVA-Local": "1"},
        ).status_code == 403
        assert local_client.post(
            "/api/v1/local/desktop/stop", headers=LOCAL_HEADERS,
        ).status_code == 204
