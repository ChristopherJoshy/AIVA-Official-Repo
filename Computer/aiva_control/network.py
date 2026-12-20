from __future__ import annotations

import ipaddress
import socket

import psutil


def local_addresses() -> list[dict[str, str]]:
    result: list[dict[str, str]] = []
    for interface_name, addresses in psutil.net_if_addrs().items():
        status = psutil.net_if_stats().get(interface_name)
        if status is not None and not status.isup:
            continue
        for address in addresses:
            if address.family != socket.AF_INET:
                continue
            try:
                parsed = ipaddress.ip_address(address.address)
            except ValueError:
                continue
            if parsed.is_loopback or parsed.is_link_local or not parsed.is_private:
                continue
            result.append({"interface": interface_name, "address": str(parsed)})
    unique: dict[str, dict[str, str]] = {item["address"]: item for item in result}
    return sorted(unique.values(), key=lambda item: (item["interface"].casefold(), item["address"]))


def _preferred_addresses(addresses: list[dict[str, str]]) -> list[dict[str, str]]:
    """Prefer all Wi-Fi addresses, otherwise use only the first available interface."""
    wifi_names = ("wi-fi", "wifi", "wlan", "wireless")
    wifi = [item for item in addresses if any(name in item["interface"].casefold() for name in wifi_names)]
    return wifi or addresses[:1]


def preferred_local_address() -> str | None:
    selected = _preferred_addresses(local_addresses())
    return selected[0]["address"] if selected else None


def local_host_name() -> str:
    return socket.gethostname()
