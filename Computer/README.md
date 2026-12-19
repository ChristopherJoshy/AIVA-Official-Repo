# AIVA Connect for Windows

The Windows desktop app is a Flutter window with a bundled Python agent. It manages laptop approvals without launching a browser. The existing phone web controller and versioned API are still available to clients.

## Open the desktop app

Run `dist\AIVA-Connect-Setup-x64.exe` and choose **AIVA Connect** from Start, or run `dist\AIVA\AIVA.exe` directly from the intact build folder. The installer is a local, unsigned Windows x64 build. Build products are ignored by Git. The user does not need a Python or Flutter installation.

1. On launch, **Local only** means the agent listens on this PC. Settings controls the display name, port, and optional read-only folder list. **Save and restart** ends any session and returns to local mode.
2. For phone access, use trusted Private Wi-Fi. If needed, create HTTPS certificates in Settings. Trust only the public CA on the phone, and configure the narrow firewall rule below. AIVA does not change trust stores, firewall rules, or network profiles. If the address changed, refresh the server certificate in Settings.
3. Select **Enable Wi-Fi**, then use the displayed HTTPS address on the phone. Create a pairing code, review the requested permissions and approve or decline in the desktop window. Screen viewing and control still need their own Windows prompt. Use **Stop screen access** to cancel pending or active sharing. **Revoke** removes a paired device.
4. Closing the window stops the managed agent. Restarting preserves approved devices and saved preferences, but never resumes Wi-Fi sharing automatically. If a standalone agent is already using the port, stop it or choose a different port. Do not run two agents against the same data directory.

### Devices & Access

Choose **Devices & Access** from the header, or use the navigation menu in a narrow window. Select a controller to see its permissions, pairing date and last recorded contact. This timestamp is not a presence check. The page and Overview share a single pairing request and code. Revoking a device ends its access; pair again to change grants. Screen requests still require separate consent.

### My Workflow

Choose **New task**. Enter the details directly, or try “Prepare slides tomorrow by 5 pm, 90 min, high priority, remind me at 1:45 pm” and **Fill from text**. Review the draft, set dependencies and save. The offline English parser recognizes limited date, time, duration and priority phrases. A deadline does not reserve time. Find undated items under **Tasks**. Use **Edit task** to set a time or reminder. **Today** includes scheduled and due work as well as outstanding issues.

In **Schedule**, review working hours, select up to 20 tasks with durations and choose **Suggest schedule**. Check the before/after times before applying. The solver uses the next seven days, preserving pinned and unselected slots. Turn on **Only on-time finishes** to reject suggestions with late tasks. Reminders appear on all pages while the app runs; reopen AIVA to review missed reminders. Local planning works when the connectivity agent is stopped. Data stays under the Windows account that created it. No remote task access, automatic execution or cloud synchronization is enabled.

### Inspect the PiCar-X

On a wide Overview, drag the model horizontally to rotate or vertically to tilt. Scroll over it to zoom, then Shift-drag to pan. Double-click or select the reset arrow to return to the opening view. With the viewer focused, use the arrow keys, plus, minus and Home. This is an offline preview of the chassis; it does not operate a robot.

## Build the x64 release

From `Computer/`, use Windows x64, Python 3.11 with Tk, Flutter 3.50.3 stable, LLVM-MinGW UCRT x64 (tested with 20261202) and Inno Setup 6.7.3. The build uses the Flutter Windows embedder directly, not a browser or WebView. Put `flutter`, `clang++`, `windres` and `ISCC.exe` on PATH or pass absolute paths with `-Flutter`, `-LlvmBin` (directory), `-Inno` and `-Python`.

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -e ".[dev,browser,planner]" "pyinstaller>=6.12,<7"
flutter precache --windows
.\Build-Windows.ps1
python -m pytest -rs
python tests\windows_smoke.py
python tests\planner_smoke.py
cd windows_app
dart analyze lib test tool
flutter test
dart tool\agent_smoke.dart
```

`-SkipInstaller` builds the runnable folder only. `-SkipAgent` reuses both packaged helpers for UI-only iteration after a complete build. To isolate the scientific dependencies, pass `-PlannerPython` with an absolute path to another Python 3.11 environment with the planner extras and PyInstaller. Run `python -m pytest tests/test_planner.py` in that environment. Close any running desktop window before building or running the window test. Tests use temporary data. Do not add personal files to `dist/AIVA/`: the installer packages that folder.

## Connectivity decision

**All discovery, pairing, and control use the same local Wi-Fi/LAN. Bluetooth is not used.** AIVA agent discovery uses mDNS (`_aiva-agent._tcp.local.`). Generate a one-time code in the laptop's local monitor and explicitly approve the phone there. Internet/WAN access is not configured.

The installable controller runs in a standalone app window on supported desktop and mobile browsers. Its app shell can load offline; pairing, discovery, and control still require the Windows agent on the same local network.

The two requested connectivity screens are included:

1. **Available devices** — AIVA agents advertised on the same LAN, their reachability, and a pairing form for the selected computer.
2. **Connection** — the active computer, local-network addresses, paired controller identity, permissions, and a disconnect action.

After pairing, the controller also provides read-only approved-folder browsing, Windows system/storage information, and an on-demand remote screen session. Windows must be unlocked and signed in. Screen access prompts for local approval and expires automatically; mouse/keyboard input is separately permissioned.

## Standalone Python agent and reference web controller (development)

```powershell
# Run from the directory containing pyproject.toml and Start-Aiva.ps1 (Computer in the monorepo).
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -e ".[dev]"
python -m aiva_control
```

Open `http://127.0.0.1:8765` for the local preview and `/host` to manage pairing. For phone access, stop that preview, generate the local CA and server certificate once, and trust only the CA certificate on Windows and the phone:

```powershell
python -m aiva_control --create-local-cert
# Use the paths printed by the command:
certutil -user -addstore Root "PATH\local-ca.pem"
$env:AIVA_ALLOWED_ROOTS = 'C:\Path\To\ApprovedFolder'
.\Start-Aiva.ps1
```

Install the `local-ca.pem` certificate on the phone using its certificate/security settings. The CA key and server private key must never leave the Windows computer. The LAN mode deliberately refuses to start without TLS. Do not expose this service to the public internet or port-forward it.

Open the printed HTTPS Wi-Fi URL in the phone browser and select the laptop. The launcher opens the laptop's local monitor. Click **Create pairing code** there, enter it on the phone, then review and approve the request on the laptop. In Edge or Chrome, use **Install AIVA** or the browser's install menu; in Safari on iPhone/iPad, use **Share → Add to Home Screen**. Keep using the same HTTPS address to retain pairing. mDNS does not replace the initial URL/certificate trust step.

Allow the selected TCP port through Windows Defender Firewall on **Private networks only**, scoped to the controller's Wi-Fi IP for the phone test. The launcher checks the network profile and refuses to start on a Public network. If the laptop's IP changes, stop AIVA, run `python -m aiva_control --refresh-server-cert`, and restart it. This replaces only `server.pem` so devices can continue to trust the same CA. Use the new URL and pair again if prompted. Keep private keys out of the project folder and source control.

For a first Android test, restrict the firewall rule further to the phone's Wi-Fi IP. On a trusted Private network, use an elevated PowerShell window and substitute the actual Wi-Fi interface name and addresses:

```powershell
New-NetFirewallRule -DisplayName 'AIVA Android test' -Direction Inbound -Action Allow `
  -Profile Private -InterfaceAlias 'Wi-Fi' -Protocol TCP -LocalPort 8765 `
  -LocalAddress 'LAPTOP_WIFI_IP' -RemoteAddress 'ANDROID_WIFI_IP'
```

On Android, use Settings to **install a CA certificate** from `local-ca.pem` (menu labels vary by device). Open the LAN URL in Chrome, confirm there is no HTTPS error, and pair in the browser before installing the PWA. Remove the test firewall rule when finished with `Remove-NetFirewallRule -DisplayName 'AIVA Android test'`.

The launcher resolves the TLS directory through the same Python installation and settings as the agent. Microsoft Store Python can redirect the data directory, so use the resolved paths printed by the certificate command. The generator refuses to overwrite a partial certificate set; recover any missing CA or key files from a protected backup before trying to refresh the server certificate.

To enable file access, set `AIVA_ALLOWED_ROOTS` to one or more approved folders, separated by `;` on Windows. When unset, no folders are exposed. Choose folders outside the AIVA data directory. The data directory and its contents remain private even when a parent folder is shared. The file API is read-only; remote mouse and keyboard access can still interact with Windows applications as the signed-in user. For the initial phone check, use a dedicated test folder and test mouse and keyboard in Notepad.

## Security and scope

- The development default binds only to loopback. LAN mode requires HTTPS.
- Pairing codes expire after five minutes and are one-use. Session credentials are random, stored hashed in SQLite, held in an HttpOnly/SameSite cookie by the web UI, and individually revocable.
- Permissions are per paired controller: `system.read`, `files.read`, `screen.view`, and `screen.control`. Screen actions require a fresh local Windows approval and an active, expiring session.
- The agent should run as the signed-in, non-administrator Windows user. It does not install a service, bypass Windows prompts, or access the lock screen.
- The Windows user's local monitor is available at `https://127.0.0.1:8765/host` in LAN mode. It can generate pairing codes, approve or decline phone requests, revoke a phone, and stop pending or active screen sessions.
- This is an early implementation foundation, not a security-audited release. Keep it on a trusted private network and review the threat model before real household use.

## Current implementation boundary

This build targets a Windows host and a phone browser on the same Wi-Fi. It does not yet include a native Android/iOS package, internet access, file writes, unattended screen access, AI-driven desktop actions, the Raspberry Pi adapter, or the wider nine-module AIVA features. These remain later, separately tested work. The Pi reuse point is the stable `/api/v1` contract and the platform-independent device/session models.

## Tests

```powershell
python -m pytest
```

For an automated phone-sized browser check on Windows with Microsoft Edge, use the same environment:

```powershell
python -m pip install -e ".[dev,browser]"
python tests/browser_smoke.py
```

The test runs isolated browser contexts against a temporary HTTPS loopback server. It trusts only the generated test key for the browser exception, and does not install a CA or change firewall rules. For another Chromium browser, set `AIVA_BROWSER` to its executable. The HTTPS integration test independently verifies the chain with the temporary CA. The disconnected-screen check uses a synthetic frame and simulated session. Neither test operates the real Windows desktop or validates an Android network.

Physical phone sign-off: pair and reopen the installed app after an agent restart; read a test file; approve a view-only session; then approve a new control session and click and type in Notepad. Check that denying a prompt, stopping from `/host`, locking Windows, expiring the session, and revoking the phone prevent continued viewing and input.
