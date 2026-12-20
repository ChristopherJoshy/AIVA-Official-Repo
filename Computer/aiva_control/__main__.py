from __future__ import annotations

import argparse
import sys
from pathlib import Path

import uvicorn

from .app import create_app
from .certificates import create_local_certificate, refresh_server_certificate
from .config import Settings


def main() -> None:
    parser = argparse.ArgumentParser(description="Run the AIVA local-network control agent")
    parser.add_argument("--lan", action="store_true", help="Listen on the local network (requires TLS)")
    parser.add_argument("--host", help="Bind address; defaults to loopback, or all interfaces with --lan")
    parser.add_argument("--port", type=int, help="HTTPS/HTTP port (default: 8765)")
    parser.add_argument("--cert", help="TLS certificate in PEM format (required for LAN mode)")
    parser.add_argument("--key", help="TLS private key in PEM format (required for LAN mode)")
    certificates = parser.add_mutually_exclusive_group()
    certificates.add_argument(
        "--create-local-cert",
        action="store_true",
        help="Create a local CA and HTTPS certificate under the AIVA data directory, then exit",
    )
    certificates.add_argument(
        "--refresh-server-cert",
        action="store_true",
        help="Reissue the HTTPS server certificate for the current addresses using the existing CA and keys",
    )
    args = parser.parse_args()

    settings = Settings.from_env()
    if args.create_local_cert or args.refresh_server_cert:
        issue_certificate = create_local_certificate if args.create_local_cert else refresh_server_certificate
        try:
            cert, key, ca = issue_certificate(settings.data_dir.resolve())
        except (OSError, ValueError) as error:
            print(f"Certificate setup error: {error}", file=sys.stderr)
            raise SystemExit(2) from error
        print(f"Server certificate: {cert}")
        print(f"Server private key: {key}")
        print(f"Install/trust this CA certificate on the Windows user account and phone: {ca}")
        print("Never copy or share local-ca.key or server.key.")
        return

    host = args.host or ("0.0.0.0" if args.lan else settings.host)
    cert = args.cert or (str(settings.tls_cert) if settings.tls_cert else None)
    key = args.key or (str(settings.tls_key) if settings.tls_key else None)
    if args.lan and (not cert or not key):
        parser.error("--lan requires --cert and --key; unencrypted remote control is intentionally disabled")
    settings = Settings(
        data_dir=settings.data_dir,
        allowed_roots=settings.allowed_roots,
        agent_name=settings.agent_name,
        host=host,
        port=args.port or settings.port,
        tls_cert=Path(cert) if cert else None,
        tls_key=Path(key) if key else None,
        secure_cookie=bool(cert and key),
    )
    try:
        settings.validate()
    except ValueError as error:
        print(f"Configuration error: {error}", file=sys.stderr)
        raise SystemExit(2) from error

    uvicorn.run(
        create_app(settings),
        host=settings.host,
        port=settings.port,
        ssl_certfile=str(settings.tls_cert) if settings.tls_cert else None,
        ssl_keyfile=str(settings.tls_key) if settings.tls_key else None,
        access_log=False,
        server_header=False,
        proxy_headers=False,
    )


if __name__ == "__main__":
    main()
