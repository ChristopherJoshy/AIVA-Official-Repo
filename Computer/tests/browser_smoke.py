import base64
import hashlib
import os
import re
import time
from datetime import datetime, timedelta, timezone
from pathlib import Path
from tempfile import TemporaryDirectory
from urllib.parse import urlsplit

from cryptography import x509
from cryptography.hazmat.primitives.serialization import Encoding, PublicFormat
from playwright.sync_api import expect, sync_playwright

from aiva_control.certificates import create_local_certificate
from test_https import serve


def check_screen_interruption(browser, url):
    page = browser.new_page(service_workers='block')
    image = Path(__file__).resolve().parents[1] / 'aiva_control/web/icons/aiva-192.png'
    frame_requests = []

    def simulate(route):
        path = urlsplit(route.request.url).path
        if path == '/api/v1/me':
            route.fulfill(json={'permissions': ['screen.view']})
        elif path == '/api/v1/devices/discover':
            route.fulfill(json={'devices': []})
        elif path == '/api/v1/desktop/session' and route.request.method == 'POST':
            route.fulfill(json={'session_id': 'fixture', 'control_enabled': False, 'expires_at': time.time() + 7, 'expires_in_seconds': 7})
        elif path == '/api/v1/desktop/snapshot':
            frame_requests.append(route)
            if len(frame_requests) == 1:
                route.fulfill(path=image, content_type='image/png')
        else:
            route.abort()

    try:
        page.route('**/api/v1/**', simulate)
        page.goto(url + '/#screen')
        page.locator('#start-screen').click()
        frame = page.locator('#desktop-image')
        expect(frame).to_have_js_property('naturalWidth', 192)
        expect(page.locator('#screen-session-status')).to_have_text('Connection interrupted')
        assert len(frame_requests) > 1
        assert frame.get_attribute('src') is None
        expect(page.locator('#screen-active')).to_be_hidden(timeout=7000)
        expect(page.locator('#start-screen')).to_be_enabled()
    finally:
        page.close()


def check_screen_clock_skew(browser, url, clock_offset_ms):
    page = browser.new_page(service_workers='block')
    image = Path(__file__).resolve().parents[1] / 'aiva_control/web/icons/aiva-192.png'
    host_time = datetime(2026, 1, 1, tzinfo=timezone.utc)
    controller_time = host_time + timedelta(milliseconds=clock_offset_ms)
    grant_seconds = 300
    deleted = []

    def simulate(route):
        path = urlsplit(route.request.url).path
        if path == '/api/v1/me':
            route.fulfill(json={'permissions': ['screen.view']})
        elif path == '/api/v1/devices/discover':
            route.fulfill(json={'devices': []})
        elif path == '/api/v1/desktop/session' and route.request.method == 'POST':
            route.fulfill(json={
                'session_id': 'fixture',
                'control_enabled': False,
                'expires_at': host_time.timestamp() + grant_seconds,
                'expires_in_seconds': grant_seconds,
            })
        elif path == '/api/v1/desktop/session' and route.request.method == 'DELETE':
            deleted.append(route.request.url)
            route.fulfill(status=204)
        elif path == '/api/v1/desktop/snapshot':
            route.fulfill(path=image, content_type='image/png')
        else:
            route.abort()

    try:
        page.clock.install(time=controller_time - timedelta(minutes=1))
        page.clock.pause_at(controller_time)
        page.route('**/api/v1/**', simulate)
        page.goto(url + '/#screen')
        page.locator('#start-screen').click()
        active = page.locator('#screen-active')
        expect(page.locator('#desktop-image')).to_have_js_property('naturalWidth', 192)
        page.clock.fast_forward(grant_seconds * 1000 - 1)
        expect(active).to_be_visible()
        assert not deleted
        with page.expect_response(lambda response: response.request.method == 'DELETE' and response.status == 204):
            page.clock.run_for(1)
        expect(active).to_be_hidden()
        expect(page.locator('#start-screen')).to_be_enabled()
        assert len(deleted) == 1
    finally:
        page.close()


def run() -> None:
    with TemporaryDirectory() as directory, sync_playwright() as playwright:
        data = Path(directory) / "instance"
        shared = Path(directory) / "Approved test folder"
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
                check_screen_interruption(browser, url)
                for offset_ms in (301_000, 45_000, -600_000):
                    check_screen_clock_skew(browser, url, offset_ms)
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
                print("Browser smoke passed: pairing, nested folders, pagination, system, permissions, revocation and clock-skew expiry")
        finally:
            browser.close()


if __name__ == "__main__":
    run()
