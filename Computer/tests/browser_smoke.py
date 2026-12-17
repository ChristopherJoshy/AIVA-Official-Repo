import base64
import hashlib
import os
import re
from pathlib import Path
from tempfile import TemporaryDirectory

from cryptography import x509
from cryptography.hazmat.primitives.serialization import Encoding, PublicFormat
from playwright.sync_api import expect, sync_playwright

from aiva_control.certificates import create_local_certificate
from test_https import serve


def run() -> None:
    with TemporaryDirectory() as directory, sync_playwright() as playwright:
        data = Path(directory)
        shared = data / "Approved test folder"
        nested = shared / "Nested"
        nested.mkdir(parents=True)
        (nested / "example.txt").write_text("AIVA smoke test", encoding="utf-8")
        for index in range(201):
            (shared / f"file-{index:03d}.txt").touch()
        executable = os.environ.get("AIVA_BROWSER")
        certificates = create_local_certificate(data)
        public_key = x509.load_pem_x509_certificate(certificates[0].read_bytes()).public_key()
        spki = public_key.public_bytes(Encoding.DER, PublicFormat.SubjectPublicKeyInfo)
        pin = base64.b64encode(hashlib.sha256(spki).digest()).decode("ascii")
        browser = playwright.chromium.launch(executable_path=executable, channel=None if executable else "msedge",
                                             args=[f"--ignore-certificate-errors-spki-list={pin}"])
        try:
            with serve(data, shared, *certificates) as (client, _):
                url = str(client.base_url).rstrip("/")
                monitor = browser.new_page()
                phone = browser.new_page(viewport={"width": 390, "height": 844},
                                         is_mobile=True, has_touch=True)
                failures = []
                for page in (monitor, phone):
                    page.on("pageerror", lambda error: failures.append(str(error)))
                monitor.goto(url + "/host")
                phone.goto(url)
                phone.locator("#device-list .device-card").tap()
                phone.locator("#connect-action").tap()
                monitor.locator("#host-create-code").click()
                message = monitor.locator("#host-pairing-message")
                expect(message).to_have_text(re.compile(r"Pairing code: \d{8}.*"))
                code = re.search(r"\d{8}", message.inner_text()).group()
                for index, digit in enumerate(code):
                    phone.locator(".otp-box").nth(index).fill(digit)
                phone.locator("#pair-action").tap()
                monitor.get_by_role("button", name="Approve", exact=True).click()
                nav = phone.locator("#feature-bottom-nav")
                nav.locator('[data-view="files"]').tap()
                listing = phone.locator("#file-listing")
                listing.get_by_text("Open →").tap()
                expect(listing).to_contain_text("example.txt")
                phone.locator("#folder-up").tap()
                listing.get_by_role("button", name="Next").tap()
                expect(listing).to_contain_text("file-200.txt")
                listing.get_by_role("button", name="Previous").tap()
                expect(listing).to_contain_text("file-000.txt")
                nav.locator('[data-view="system"]').tap()
                expect(phone.locator("#system-content")).to_contain_text("Windows")
                nav.locator('[data-view="screen"]').tap()
                expect(phone.locator("#start-screen")).to_be_disabled()
                monitor.on("dialog", lambda dialog: dialog.accept())
                monitor.get_by_role("button", name="Revoke").click()
                expect(monitor.locator("#host-controllers")).to_contain_text("No paired phones")
                phone.reload()
                expect(phone.locator("#device-list .device-card")).to_be_visible()
                expect(nav).to_be_hidden()
                assert not failures, failures
                phone.close()
                monitor.close()
                print("Browser smoke passed: pairing, nested folders, pagination, system, permissions and revocation")
        finally:
            browser.close()


if __name__ == "__main__":
    run()
