import socket
import ssl
import threading
import time
from contextlib import contextmanager

import httpx
import uvicorn

from aiva_control.app import create_app
from aiva_control.certificates import create_local_certificate
from aiva_control.config import Settings


@contextmanager
def serve(data_dir, root, cert, key, ca, *, port=0):
    with socket.socket() as listener:
        listener.bind(("127.0.0.1", port))
        port = listener.getsockname()[1]
        settings = Settings(data_dir, (root,), "Test PC", port=port, tls_cert=cert, tls_key=key, secure_cookie=True)
        config = uvicorn.Config(create_app(settings), ssl_certfile=str(cert), ssl_keyfile=str(key),
                                proxy_headers=False, access_log=False, ws="none", log_level="error")
        server = uvicorn.Server(config)
        worker = threading.Thread(target=server.run, kwargs={"sockets": [listener]}, daemon=True)
        worker.start()
        try:
            deadline = time.monotonic() + 10
            while worker.is_alive() and not server.started and time.monotonic() < deadline:
                time.sleep(0.02)
            assert server.started
            url = f"https://127.0.0.1:{port}"
            context = ssl.create_default_context(cafile=str(ca))
            context.verify_flags |= ssl.VERIFY_X509_STRICT
            with httpx.Client(base_url=url, verify=context, trust_env=False) as client:
                yield client, {"Origin": url, "X-AIVA-Local": "1"}
        finally:
            server.should_exit = True
            worker.join(timeout=10)
            assert not worker.is_alive()


def test_https_v1_pair_deny_approve_restart_and_revoke(tmp_path, approved_root):
    data = tmp_path / 'instance'
    args = (data, approved_root, *create_local_certificate(data))
    with serve(*args) as (client, local):
        health = client.get("/api/v1/health").raise_for_status().json()
        assert health["service"] == "aiva-control-agent"
        assert client.get("/host").status_code == 200
        assert client.get("/api/v1/files/roots").status_code == 401
        for approve in (False, True):
            code = client.post("/api/v1/local/pairing/code", headers=local).raise_for_status().json()["code"]
            payload = {"code": code, "controller_name": "Integration client"}
            request = client.post("/api/v1/pair", json=payload)
            assert request.status_code == 202
            assert client.post("/api/v1/pair", json=payload).status_code == 410
            ticket = {"ticket": request.json()["ticket"]}
            assert client.post("/api/v1/pair/claim", json=ticket).status_code == 202
            pending = client.get("/api/v1/local/pairing").json()["pending"]
            decision = f"/api/v1/local/pairing/{pending['id']}/decision"
            assert client.post(decision, headers=local, json={"approve": approve}).status_code == 204
            claim = client.post("/api/v1/pair/claim", json=ticket)
            assert claim.status_code == (200 if approve else 410)
            assert client.post("/api/v1/pair/claim", json=ticket).status_code == 410
        cookie = claim.headers["set-cookie"].lower()
        assert all(flag in cookie for flag in ("secure", "httponly", "samesite=strict"))
        controller = client.get("/api/v1/me").json()
        assert controller["permissions"] == ["files.read", "system.read"]
        cookies = client.cookies
        origin = client.base_url

    with serve(*args, port=origin.port) as (client, local):
        assert client.base_url == origin
        assert client.get("/api/v1/health").json()["device_id"] == health["device_id"]
        assert client.get("/api/v1/system").status_code == 401
        client.cookies = cookies
        assert client.get("/api/v1/me").json() == controller
        assert client.get("/api/v1/system").status_code == 200
        client.headers["Authorization"] = f"Bearer {cookies['aiva_session']}"
        client.cookies.clear()
        assert client.get("/api/v1/agent").json()["id"] == health["device_id"]
        roots = client.get("/api/v1/files/roots").json()
        assert roots["access"] == "read-only"
        params = {"root_id": roots["roots"][0]["id"], "path": "notes.txt"}
        file = client.get("/api/v1/files/download", params=params)
        assert file.content == b"AIVA test file" and file.headers["cache-control"] == "no-store"
        assert client.delete(f"/api/v1/local/controllers/{controller['id']}", headers=local).status_code == 204
        assert client.get("/api/v1/files/download", params=params).status_code == 401
