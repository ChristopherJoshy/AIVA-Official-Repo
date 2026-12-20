from __future__ import annotations

import os
import platform
from dataclasses import dataclass
from pathlib import Path

_LOOPBACK_HOSTS = frozenset({"127.0.0.1", "localhost", "::1"})


def default_data_dir() -> Path:
    if platform.system() == "Windows":
        base = Path(os.environ.get("LOCALAPPDATA", Path.home() / "AppData" / "Local"))
    else:
        base = Path(os.environ.get("XDG_DATA_HOME", Path.home() / ".local" / "share"))
    return base / "AIVA" / "control"


def instance_dir(configured: Path) -> Path:
    directory = configured.resolve()
    if os.getenv('AIVA_DATA_DIR') or directory.exists() or 'LOCALAPPDATA' not in os.environ:
        return directory
    packages = Path(os.environ['LOCALAPPDATA']) / 'Packages'
    prior = [p for p in packages.glob('PythonSoftwareFoundation.Python.*/LocalCache/Local/AIVA/control')
             if (p / 'device-id').is_file() or (p / 'tls/local-ca.pem').is_file()]
    if len(prior) > 1:
        raise ValueError('Multiple AIVA installations found. Select one with AIVA_DATA_DIR.')
    return prior[0] if prior else directory


@dataclass(frozen=True)
class Settings:
    data_dir: Path
    allowed_roots: tuple[Path, ...]
    agent_name: str
    host: str = "127.0.0.1"
    port: int = 8765
    tls_cert: Path | None = None
    tls_key: Path | None = None
    pairing_code_ttl_seconds: int = 300
    session_ttl_seconds: int = 60 * 24 * 60 * 60
    desktop_session_ttl_seconds: int = 5 * 60
    desktop_consent_timeout_seconds: int = 60
    secure_cookie: bool = False

    @classmethod
    def from_env(cls) -> "Settings":
        configured_roots = os.environ.get("AIVA_ALLOWED_ROOTS", "").strip()
        roots = (
            tuple(Path(value.strip()).expanduser() for value in configured_roots.split(";") if value.strip())
            if configured_roots
            else ()
        )
        cert = os.environ.get("AIVA_TLS_CERT")
        key = os.environ.get("AIVA_TLS_KEY")
        return cls(
            data_dir=Path(os.environ.get("AIVA_DATA_DIR", default_data_dir())).expanduser(),
            allowed_roots=roots,
            agent_name=os.environ.get("AIVA_DEVICE_NAME", platform.node() or "AIVA Windows PC"),
            host=os.environ.get("AIVA_HOST", "127.0.0.1"),
            port=int(os.environ.get("AIVA_PORT", "8765")),
            tls_cert=Path(cert).expanduser() if cert else None,
            tls_key=Path(key).expanduser() if key else None,
            secure_cookie=bool(cert and key),
        )

    @property
    def scheme(self) -> str:
        return "https" if self.tls_cert and self.tls_key else "http"

    def validate(self) -> None:
        if not 1 <= self.port <= 65535:
            raise ValueError("Port must be between 1 and 65535")
        if self.host not in _LOOPBACK_HOSTS:
            if not self.tls_cert or not self.tls_key:
                raise ValueError("Binding to a LAN interface requires a TLS certificate and private key")
            if not self.tls_cert.is_file() or not self.tls_key.is_file():
                raise ValueError("The configured TLS certificate and private key must exist")
        if bool(self.tls_cert) != bool(self.tls_key):
            raise ValueError("TLS certificate and key must be configured together")
        if self.tls_cert and not self.secure_cookie:
            raise ValueError("HTTPS requires secure controller cookies")
