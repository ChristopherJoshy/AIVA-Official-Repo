# Computer history

## 2026-12-31 — Arjuntn2005

Updated the Windows interface with offline Pixelify Sans, segmented navigation, device and permission rows, adaptive Settings fields and refreshed Workflow views. Preserved the PiCar-X layout when computer names wrap, pairing requests or screen-access notices appear, or enlarged text restores the original address layout. Added regression tests for viewer placement, connection labels, the calendar and device selection across window and text-size changes. The PiCar-X renderer, controller, planner and agent interfaces remain unchanged.

## 2026-12-20 — Arjuntn2005

Returned the host-computed remaining screen-session duration as `expires_in_seconds` and based the web controller countdown on it instead of comparing the host timestamp with the controller clock. Added API and browser regressions for clocks ahead and behind the host.

## 2026-12-19 — Arjuntn2005

Set `SO_REUSEADDR` on the desktop helper's Linux TCP sockets before binding. Retained exclusive Windows binding. Extended the packaged loopback smoke check to relaunch immediately on the original port and reuse a saved controller. Added same-origin HTTPS cookie and simulated view-session restart regressions.

Restricted desktop discovery to the bound adapter and excluded the entire AIVA instance directory from read-only shares. Clear stale browser frames on interruption and end the displayed screen session at expiry. Added overlapping-share, multi-adapter and browser regressions.

Use the bound address when discovery is unavailable. Cancel stalled frame requests after three seconds and resume polling. Include the issuer key identifier on new and refreshed server certificates for strict TLS clients.

## 2026-12-17 — Arjuntn2005

Windows 0.2.0 adds Devices & Access and My Workflow with adaptive Graphite navigation, local task entry, encrypted persistence, reviewed scheduling and recoverable reminders. Kept the controller API and existing access/consent paths. Added planner model, packaged pipe, folder isolation and mixed workspace regressions.

Clarified planner and dashboard state names, preference loading and schedule formatting. Shared repeated navigation and browser error rendering logic.

## 2026-12-16 — Arjuntn2005

Replaced the Windows laptop illustration and sweep with an interactive, photo-referenced SunFounder PiCar-X. Added local Direct3D rendering, a static fallback, keyboard controls and a widget regression for orbit, tilt, zoom, scrolling and reset. Checked real release-window rendering and interaction at 125% Windows scaling.

### Earlier Graphite baseline

Implemented the Graphite base UI for the Windows Overview, screen strip, pairing, device rows and Settings. Bundled the laptop artwork and an optional ASCII sweep. Added widget checks for preserving an unfinished Settings draft across resize and incoming requests, and for retaining the stop action while session status is uncertain. Dart analysis and all four widget tests passed.

## 2026-12-15 — Arjuntn2005

Prepared the Windows AIVA Connect agent and reference PWA for integration. Added automated HTTPS lifecycle, desktop boundary, mDNS and browser checks. Corrected Windows native input sizing, consent timeout, file pagination, hidden file handling and size display. Android hardware, Windows input delivery and real teammate clients remain unverified.

Added the Flutter Windows app, packaged agent, per-user installer and desktop tests. The window now handles device approval, revocation, screen status and stop, private Wi-Fi setup and read-only folder selection. Retained the phone controller and API. Verified temporary installation, Start menu link, single instance, shutdown and uninstall on Windows x64. Python: 29 passed, one symlink skip. Flutter: two widget tests passed; packaged-agent Dart and browser smoke checks passed.
