from __future__ import annotations

import os
import platform
import time

import psutil

from .config import Settings
from .network import local_addresses


def system_snapshot(settings: Settings) -> dict[str, object]:
    memory = psutil.virtual_memory()
    storage: list[dict[str, object]] = []
    seen_mounts: set[str] = set()
    try:
        partitions = psutil.disk_partitions(all=False)
    except (OSError, RuntimeError):
        partitions = []
    for index, partition in enumerate(partitions, start=1):
        try:
            mountpoint = partition.mountpoint
            if mountpoint.startswith("\\\\") or mountpoint.startswith("//"):
                continue
            usage = psutil.disk_usage(mountpoint)
        except (OSError, RuntimeError):
            continue
        mount = os.path.splitdrive(mountpoint)[0] or mountpoint
        if mount in seen_mounts:
            continue
        seen_mounts.add(mount)
        storage.append(
            {
                "name": f"Drive {mount}" if mount else f"Storage {index}",
                "total_bytes": usage.total,
                "used_bytes": usage.used,
                "free_bytes": usage.free,
            }
        )
    addresses = local_addresses()
    interfaces: dict[str, list[str]] = {}
    for item in addresses:
        interfaces.setdefault(item["interface"], []).append(item["address"])
    return {
        "device_name": settings.agent_name,
        "operating_system": platform.system(),
        "os_release": platform.release(),
        "os_version": platform.version(),
        "architecture": platform.machine(),
        "processor": platform.processor() or "Not reported by operating system",
        "logical_cpu_count": psutil.cpu_count(logical=True),
        "memory": {"total_bytes": memory.total, "available_bytes": memory.available},
        "storage": storage,
        "network": {
            "connected": bool(addresses),
            "interfaces": interfaces,
            "transport": "same local Wi-Fi/LAN",
            "internet_required": False,
        },
        "captured_at": time.time(),
    }
