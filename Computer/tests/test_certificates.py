import ipaddress
from pathlib import Path

from cryptography import x509
from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric import ec

from aiva_control.certificates import create_local_certificate, refresh_server_certificate


def test_local_server_certificate_is_ca_signed_and_has_lan_sans(tmp_path: Path) -> None:
    server_cert_path, server_key_path, ca_cert_path = create_local_certificate(tmp_path)
    server = x509.load_pem_x509_certificate(server_cert_path.read_bytes())
    ca = x509.load_pem_x509_certificate(ca_cert_path.read_bytes())

    assert server.issuer == ca.subject
    ca.public_key().verify(server.signature, server.tbs_certificate_bytes, ec.ECDSA(server.signature_hash_algorithm))
    assert server_key_path.is_file()
    assert server.extensions.get_extension_for_class(x509.ExtendedKeyUsage).value
    sans = server.extensions.get_extension_for_class(x509.SubjectAlternativeName).value
    assert x509.DNSName("localhost") in sans
    assert x509.IPAddress(ipaddress.ip_address("127.0.0.1")) in sans
    assert x509.IPAddress(ipaddress.ip_address("::1")) in sans


def test_refresh_server_certificate_uses_new_address_and_preserves_keys(tmp_path, monkeypatch):
    old_ip = ipaddress.ip_address("192.0.2.10")
    new_ip = ipaddress.ip_address("192.0.2.11")
    monkeypatch.setattr("aiva_control.certificates.local_addresses", lambda: [{"address": str(old_ip)}])
    server, key, ca = create_local_certificate(tmp_path)
    ca_key = ca.with_suffix(".key")
    original = {path: path.read_bytes() for path in (key, ca, ca_key)}

    monkeypatch.setattr("aiva_control.certificates.local_addresses", lambda: [{"address": str(new_ip)}])
    assert refresh_server_certificate(tmp_path) == (server, key, ca)

    certificate = x509.load_pem_x509_certificate(server.read_bytes())
    certificate.verify_directly_issued_by(x509.load_pem_x509_certificate(original[ca]))
    assert certificate.public_key() == serialization.load_pem_private_key(original[key], password=None).public_key()
    sans = certificate.extensions.get_extension_for_class(x509.SubjectAlternativeName).value
    assert x509.IPAddress(new_ip) in sans
    assert x509.IPAddress(old_ip) not in sans
    assert {path: path.read_bytes() for path in original} == original
