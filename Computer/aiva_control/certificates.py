from __future__ import annotations

import ipaddress
import os
import platform
from datetime import datetime, timedelta, timezone
from pathlib import Path
from tempfile import TemporaryDirectory

from cryptography import x509
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import ec
from cryptography.hazmat.primitives.asymmetric.types import CertificatePublicKeyTypes
from cryptography.x509.oid import ExtendedKeyUsageOID, NameOID

from .network import local_addresses


def create_local_certificate(data_dir: Path) -> tuple[Path, Path, Path]:
    """Create a local CA and an HTTPS certificate for this computer's LAN names/IPs."""
    output = data_dir / "tls"
    output.mkdir(parents=True, exist_ok=True)
    ca_key_path = output / "local-ca.key"
    ca_cert_path = output / "local-ca.pem"
    server_key_path = output / "server.key"
    server_cert_path = output / "server.pem"
    if any(path.exists() for path in (ca_key_path, ca_cert_path, server_key_path, server_cert_path)):
        raise FileExistsError(f"TLS files already exist in {output}; use --refresh-server-cert to update an existing set")

    hostname = _safe_dns_name(platform.node())
    now = datetime.now(timezone.utc)
    ca_key = ec.generate_private_key(ec.SECP256R1())
    ca_name = x509.Name(
        [
            x509.NameAttribute(NameOID.ORGANIZATION_NAME, "AIVA Local Development"),
            x509.NameAttribute(NameOID.COMMON_NAME, f"{hostname} AIVA Local CA"),
        ]
    )
    ca_certificate = (
        x509.CertificateBuilder()
        .subject_name(ca_name)
        .issuer_name(ca_name)
        .public_key(ca_key.public_key())
        .serial_number(x509.random_serial_number())
        .not_valid_before(now - timedelta(minutes=5))
        .not_valid_after(now + timedelta(days=3650))
        .add_extension(x509.BasicConstraints(ca=True, path_length=0), critical=True)
        .add_extension(
            x509.KeyUsage(
                digital_signature=True,
                content_commitment=False,
                key_encipherment=False,
                data_encipherment=False,
                key_agreement=False,
                key_cert_sign=True,
                crl_sign=True,
                encipher_only=False,
                decipher_only=False,
            ),
            critical=True,
        )
        .add_extension(x509.SubjectKeyIdentifier.from_public_key(ca_key.public_key()), critical=False)
        .sign(ca_key, hashes.SHA256())
    )

    server_key = ec.generate_private_key(ec.SECP256R1())
    server_certificate = _issue_server_certificate(ca_certificate, ca_key, server_key.public_key(), now, hostname)

    ca_key_path.write_bytes(
        ca_key.private_bytes(
            serialization.Encoding.PEM,
            serialization.PrivateFormat.PKCS8,
            serialization.NoEncryption(),
        )
    )
    ca_cert_path.write_bytes(ca_certificate.public_bytes(serialization.Encoding.PEM))
    server_key_path.write_bytes(
        server_key.private_bytes(
            serialization.Encoding.PEM,
            serialization.PrivateFormat.PKCS8,
            serialization.NoEncryption(),
        )
    )
    server_cert_path.write_bytes(server_certificate.public_bytes(serialization.Encoding.PEM))
    if os.name != "nt":
        ca_key_path.chmod(0o600)
        server_key_path.chmod(0o600)
        ca_cert_path.chmod(0o644)
        server_cert_path.chmod(0o644)
    return server_cert_path, server_key_path, ca_cert_path


def refresh_server_certificate(data_dir: Path) -> tuple[Path, Path, Path]:
    """Reissue the server certificate for the current addresses using the existing CA and keys."""
    output = data_dir / "tls"
    ca_cert_path = output / "local-ca.pem"
    server_key_path = output / "server.key"
    server_cert_path = output / "server.pem"
    ca = x509.load_pem_x509_certificate(ca_cert_path.read_bytes())
    ca_key = serialization.load_pem_private_key((output / "local-ca.key").read_bytes(), password=None)
    server_key = serialization.load_pem_private_key(server_key_path.read_bytes(), password=None)
    now = datetime.now(timezone.utc)
    if not isinstance(ca_key, ec.EllipticCurvePrivateKey) or ca_key.public_key() != ca.public_key():
        raise ValueError("The existing AIVA CA certificate and key do not match")
    try:
        constraints = ca.extensions.get_extension_for_class(x509.BasicConstraints).value
    except x509.ExtensionNotFound as error:
        raise ValueError("The existing AIVA certificate is missing CA basic constraints") from error
    if not constraints.ca:
        raise ValueError("The existing AIVA certificate is not a CA")
    if not ca.not_valid_before_utc <= now < ca.not_valid_after_utc:
        raise ValueError("The existing AIVA CA certificate is not currently valid")

    hostname = _safe_dns_name(platform.node())
    certificate = _issue_server_certificate(ca, ca_key, server_key.public_key(), now, hostname)
    with TemporaryDirectory(dir=output) as temp:
        draft = Path(temp) / "server.pem"
        draft.write_bytes(certificate.public_bytes(serialization.Encoding.PEM))
        draft.replace(server_cert_path)
    return server_cert_path, server_key_path, ca_cert_path


def _issue_server_certificate(
    ca_certificate: x509.Certificate,
    ca_key: ec.EllipticCurvePrivateKey,
    server_public_key: CertificatePublicKeyTypes,
    now: datetime,
    hostname: str,
) -> x509.Certificate:
    server_name = x509.Name(
        [
            x509.NameAttribute(NameOID.ORGANIZATION_NAME, "AIVA Connect"),
            x509.NameAttribute(NameOID.COMMON_NAME, f"{hostname}.local"),
        ]
    )
    sans: list[x509.GeneralName] = [
        x509.DNSName("localhost"),
        x509.DNSName(f"{hostname}.local"),
        x509.IPAddress(ipaddress.ip_address("127.0.0.1")),
        x509.IPAddress(ipaddress.ip_address("::1")),
    ]
    for item in local_addresses():
        try:
            address = ipaddress.ip_address(item["address"])
        except ValueError:
            continue
        if address not in {ipaddress.ip_address("127.0.0.1"), ipaddress.ip_address("::1")}:
            sans.append(x509.IPAddress(address))
    return (
        x509.CertificateBuilder()
        .subject_name(server_name)
        .issuer_name(ca_certificate.subject)
        .public_key(server_public_key)
        .serial_number(x509.random_serial_number())
        .not_valid_before(max(now - timedelta(minutes=5), ca_certificate.not_valid_before_utc))
        .not_valid_after(min(now + timedelta(days=825), ca_certificate.not_valid_after_utc))
        .add_extension(x509.SubjectAlternativeName(sans), critical=False)
        .add_extension(x509.BasicConstraints(ca=False, path_length=None), critical=True)
        .add_extension(x509.ExtendedKeyUsage([ExtendedKeyUsageOID.SERVER_AUTH]), critical=False)
        .add_extension(x509.SubjectKeyIdentifier.from_public_key(server_public_key), critical=False)
        .add_extension(x509.AuthorityKeyIdentifier.from_issuer_public_key(ca_key.public_key()), critical=False)
        .sign(ca_key, hashes.SHA256())
    )


def _safe_dns_name(value: str) -> str:
    result = "".join(
        character.lower() if character.isascii() and (character.isalnum() or character == "-") else "-"
        for character in value
    )
    result = result.strip("-")[:60]
    return result or "aiva-agent"
