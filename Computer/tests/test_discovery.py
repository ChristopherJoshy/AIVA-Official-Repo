from types import SimpleNamespace
from unittest.mock import Mock

from aiva_control.certificates import create_local_certificate
from aiva_control.config import Settings
from aiva_control.discovery import LanDiscovery


def test_discovery_advertises_and_withdraws_on_loopback_only(tmp_path, monkeypatch):
    monkeypatch.setattr("aiva_control.discovery.local_addresses", lambda: [{"interface": "test", "address": "127.0.0.1"}])
    cert, key, _ = create_local_certificate(tmp_path)
    settings = Settings(tmp_path, (), "Test laptop", host="0.0.0.0", tls_cert=cert, tls_key=key, secure_cookie=True)
    settings.validate()
    service = LanDiscovery(settings, "test-laptop")
    try:
        service.start()
        assert service.available
        local, = service.snapshot()
        assert local["is_this_device"] and local["scheme"] == "https"
    finally:
        service.stop()
    assert not service.available and service.snapshot() == []


def test_explicit_listener_only_advertises_its_bound_adapter(tmp_path, monkeypatch):
    selected = '192.168.5.9'
    interfaces = [{'interface': 'Wi-Fi', 'address': '192.168.1.7'}, {'interface': 'Wi-Fi 2', 'address': selected}]
    monkeypatch.setattr('aiva_control.discovery.local_addresses', lambda: interfaces)
    zeroconf = Mock()
    monkeypatch.setattr('zeroconf.Zeroconf', zeroconf)
    monkeypatch.setattr('zeroconf.ServiceBrowser', Mock())
    service = LanDiscovery(Settings(tmp_path, (), 'Test', host=selected, secure_cookie=True), 'test')
    try:
        service.start()
        assert zeroconf.call_args.kwargs['interfaces'] == [selected]
        advertised = zeroconf.return_value.register_service.call_args.args[0]
        assert advertised.parsed_addresses() == [selected]
        assert service.snapshot()[0]['addresses'] == [selected]
    finally:
        service.stop()
    interfaces.pop()
    service.start()
    assert not service.available and zeroconf.call_count == 1


def test_discovery_only_links_https_agents_and_forgets_withdrawn_peers(tmp_path):
    service = LanDiscovery(Settings(tmp_path, (), "PC"), "self")
    info = SimpleNamespace(properties={b"id": b"peer", b"name": b"Other", b"scheme": b"http"},
                           port=8765, parsed_addresses=lambda: ["127.0.0.1", "192.168.1.5"])
    service._zeroconf = SimpleNamespace(get_service_info=lambda *args, **kwargs: info)
    service._resolve("other")
    assert not service.snapshot()
    info.properties[b"scheme"] = b"https"
    service._resolve("other")
    assert service.snapshot()[0]["url"] == "https://192.168.1.5:8765"
    service._remove("other")
    assert not service.snapshot()
