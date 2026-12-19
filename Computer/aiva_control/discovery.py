from __future__ import annotations

import ipaddress
import platform
import threading
import time
from contextlib import suppress
from typing import Any

from .config import Settings, _LOOPBACK_HOSTS
from .network import _preferred_addresses, local_addresses

SERVICE_TYPE = "_aiva-agent._tcp.local."


class LanDiscovery:
    """Advertises this agent and browses AIVA agents on the local mDNS segment."""

    def __init__(self, settings: Settings, device_id: str) -> None:
        self.settings = settings
        self.device_id = device_id
        self._lock = threading.RLock()
        self._devices: dict[str, dict[str, Any]] = {}
        self._zeroconf: Any = None
        self._browser: Any = None
        self._service_info: Any = None
        self._available = False
        self._service_ids: dict[str, str] = {}

    def start(self) -> None:
        if self.settings.host in _LOOPBACK_HOSTS:
            return
        try:
            from zeroconf import IPVersion, ServiceBrowser, ServiceInfo, Zeroconf
        except ImportError:
            self._available = False
            return

        local = local_addresses()
        try:
            bound = ipaddress.ip_address(self.settings.host)
        except ValueError:
            return
        if bound.is_unspecified:
            addresses = _preferred_addresses(local)
        else:
            addresses = [item for item in local if item['address'] == str(bound)]
        packed_addresses = [ipaddress.ip_address(item["address"]).packed for item in addresses]
        if not packed_addresses:
            return
        zeroconf = None
        try:
            zeroconf = Zeroconf(interfaces=[item["address"] for item in addresses], ip_version=IPVersion.V4Only)
            service_name = f"{self.device_id}.{SERVICE_TYPE}"
            info = ServiceInfo(
                SERVICE_TYPE,
                service_name,
                addresses=packed_addresses,
                port=self.settings.port,
                server=f"{_mdns_host_name()}.local.",
                properties={
                    b"id": self.device_id.encode("ascii"),
                    b"name": self.settings.agent_name.encode("utf-8"),
                    b"scheme": self.settings.scheme.encode("ascii"),
                    b"version": b"1",
                },
            )
            zeroconf.register_service(info, allow_name_change=True)
            self._zeroconf = zeroconf
            listener = _DiscoveryListener(self)
            browser = ServiceBrowser(zeroconf, SERVICE_TYPE, listener)
        except Exception:
            self._zeroconf = None
            if zeroconf is not None:
                with suppress(Exception):
                    zeroconf.close()
            return

        self._service_info = info
        self._browser = browser
        self._available = True
        self._upsert(
            {
                "id": self.device_id,
                "name": self.settings.agent_name,
                "addresses": [item["address"] for item in addresses],
                "port": self.settings.port,
                "scheme": self.settings.scheme,
                "online": True,
                "is_this_device": True,
                "last_seen_at": time.time(),
            }
        )

    def stop(self) -> None:
        if self._zeroconf is not None:
            try:
                if self._browser is not None:
                    self._browser.cancel()
                if self._service_info is not None:
                    self._zeroconf.unregister_service(self._service_info)
            finally:
                self._zeroconf.close()
        self._zeroconf = None
        self._browser = None
        self._service_info = None
        self._available = False
        with self._lock:
            self._devices.clear()
            self._service_ids.clear()

    def _upsert(self, device: dict[str, Any]) -> None:
        with self._lock:
            self._devices[str(device["id"])] = device

    def _remove(self, service_name: str) -> None:
        with self._lock:
            device_id = self._service_ids.pop(service_name, None)
            if device_id and device_id != self.device_id:
                self._devices.pop(device_id, None)

    def _resolve(self, service_name: str) -> None:
        if self._zeroconf is None:
            return
        try:
            info = self._zeroconf.get_service_info(SERVICE_TYPE, service_name, timeout=1200)
            if info is None:
                return
            device_id = _text_property(info.properties, b"id")
            name = _text_property(info.properties, b"name")
            scheme = _text_property(info.properties, b"scheme") or "https"
            if scheme != "https" or not info.port or not 1 <= info.port <= 65535:
                return
            addresses = []
            for address in info.parsed_addresses():
                parsed = ipaddress.ip_address(address)
                if parsed.version == 4 and parsed.is_private and not (parsed.is_loopback or parsed.is_link_local or parsed.is_unspecified):
                    addresses.append(str(parsed))
            if not device_id or device_id == self.device_id or not name or not addresses:
                return
            with self._lock:
                previous = self._devices.get(device_id, {})
                self._service_ids[service_name] = device_id
            self._upsert(
                {
                    "id": device_id,
                    "name": name,
                    "addresses": sorted(set(addresses)),
                    "port": info.port,
                    "scheme": scheme,
                    "online": True,
                    "is_this_device": device_id == self.device_id,
                    "last_seen_at": time.time(),
                    "url": f"{scheme}://{addresses[0]}:{info.port}",
                    "paired_here": bool(previous.get("paired_here", False)),
                }
            )
        except Exception:
            return

    def snapshot(self) -> list[dict[str, Any]]:
        with self._lock:
            values = [dict(value) for value in self._devices.values()]
        values.sort(key=lambda item: (not item.get("is_this_device", False), str(item["name"]).casefold()))
        return values

    @property
    def available(self) -> bool:
        return self._available


class _DiscoveryListener:
    def __init__(self, owner: LanDiscovery) -> None:
        self.owner = owner

    def add_service(self, zeroconf: Any, service_type: str, name: str) -> None:
        self.owner._resolve(name)

    def update_service(self, zeroconf: Any, service_type: str, name: str) -> None:
        self.owner._resolve(name)

    def remove_service(self, zeroconf: Any, service_type: str, name: str) -> None:
        self.owner._remove(name)


def _text_property(properties: dict[bytes, bytes], key: bytes) -> str:
    value = properties.get(key, b"")
    if isinstance(value, bytes):
        return value.decode("utf-8", errors="replace")
    return str(value)


def _mdns_host_name() -> str:
    name = "".join(
        character.lower() if character.isascii() and (character.isalnum() or character == "-") else "-"
        for character in platform.node()
    )
    return name.strip("-") or "aiva-agent"
