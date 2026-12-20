from pathlib import Path

from aiva_control.storage import DeviceStore


def test_credentials_are_hashed_and_revocable(tmp_path: Path) -> None:
    store = DeviceStore(tmp_path / "controllers.sqlite3", 3600)
    store.initialize()
    principal, token = store.create_controller("Test phone", {"system.read"})

    assert store.authenticate(token) == principal
    raw_db = (tmp_path / "controllers.sqlite3").read_bytes()
    assert token.encode("ascii") not in raw_db
    assert store.list_controllers()[0]["permissions"] == ["system.read"]

    assert store.revoke(principal.device_id)
    assert store.authenticate(token) is None
    assert not store.revoke(principal.device_id)


def test_legacy_pair_manager_loses_management_without_losing_regular_access(tmp_path: Path) -> None:
    store = DeviceStore(tmp_path / "controllers.sqlite3", 3600)
    store.initialize()
    principal, token = store.create_controller("First phone", {"system.read"})
    with store._connect() as connection:
        connection.execute(
            "UPDATE controllers SET permissions_json = ? WHERE device_id = ?",
            ('["system.read", "pair.manage"]', principal.device_id),
        )
    assert store.authenticate(token) == principal
    assert store.list_controllers()[0]["permissions"] == ["system.read"]
