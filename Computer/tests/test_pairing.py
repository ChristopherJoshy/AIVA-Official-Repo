import pytest

from aiva_control.pairing import PairingManager


def test_pairing_code_is_one_use() -> None:
    manager = PairingManager(ttl_seconds=30)
    code = manager.rotate()
    assert manager.consume(code, "192.168.1.20") == code
    with pytest.raises(TimeoutError):
        manager.consume(code, "192.168.1.20")


def test_pairing_code_rate_limits_invalid_attempts() -> None:
    manager = PairingManager(ttl_seconds=30, max_attempts=2)
    code = manager.rotate()
    for _ in range(2):
        with pytest.raises(ValueError):
            manager.consume("00000000" if code != "00000000" else "11111111", "192.168.1.20")
    with pytest.raises(PermissionError):
        manager.consume(code, "192.168.1.20")
