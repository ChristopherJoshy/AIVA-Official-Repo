# Computer — Code Documentation

See the [v1 integration contract](API.md) and [Windows setup](../../../Computer/README.md).

## Desktop startup and shutdown

1. A Windows session mutex prevents duplicate windows. The Win32 runner hosts the compiled Dart UI and places itself in a kill-on-close job so its children cannot survive the last job handle. The Flutter app owns its agent; it never attaches to an arbitrary listener on the configured port.
2. `windows_agent.py` resolves the data directory, reusing a single legacy Microsoft Store Python data directory when the normal one does not exist. `AIVA_DATA_DIR` takes precedence. Desktop preferences in `windows.json` override the initial name, port and folder defaults. The application never copies key material into the build folder.
3. The child binds sockets before reporting readiness over stdout. Standard input stays open for the lifetime of the parent. Closing it requests a Uvicorn shutdown during a mode switch. Process exit also closes the job. The Flutter client checks the service and installation ID over loopback before displaying connected status. It uses the local CA for HTTPS, disables redirects and sends the existing Origin and local headers.
4. Each launch starts in local mode. Wi-Fi is an explicit restart after checking the selected adapter's Windows profile and certificate coverage. An unsuccessful switch is shown as stopped. The laptop polls pairing and screen state every two seconds. Replies from an earlier mode or action are discarded. The user can stop screen access even if status polling fails.

The helper binds its own sockets before handing them to Uvicorn. On Linux a client can keep its end open after the server exits, leaving the server connection in `FIN_WAIT_2` before `TIME_WAIT`. Both launches set `SO_REUSEADDR` before binding so closing connections need not prevent a same-address restart. This does not enable `SO_REUSEPORT` or allow sharing an active TCP listener. Windows uses `SO_EXCLUSIVEADDRUSE` instead.

The [desktop tests](../../../Computer/tests/test_windows_agent.py) exercise startup, restart, conflict handling and certificate checks. [Window smoke](../../../Computer/tests/windows_smoke.py) pairs a temporary `system.read` controller, closes the packaged window and relaunches it before waiting for the old child. The new child must own the same loopback port and recognize the original cookie. This checks inactive screen status, not the termination of a previously active session. The same-address HTTPS browser and live consent checks require a separate run. [Widget tests](../../../Computer/windows_app/test/dashboard_test.dart) use a test agent, while [Dart smoke](../../../Computer/windows_app/tool/agent_smoke.dart) uses the real packaged agent. None of these automated checks enable external Wi-Fi access.

[HTTPS integration](../../../Computer/tests/test_https.py) restarts a loopback TLS server on the same origin and tests the saved cookie before testing bearer authentication separately. The [API test](../../../Computer/tests/test_api.py) uses simulated consent and a synthetic frame to verify that the pairing survives a new app instance but the old view grant does not. Neither test accesses the real desktop.

When the desktop binds an explicit address, mDNS uses that address only. If the adapter disappears, discovery does not switch to a different adapter. Wildcard listeners retain the preferred-interface selection. `ReadOnlyFiles` excludes the resolved installation directory from configured roots, listings and downloads, including TLS material, settings, controller records and the planner store. Keep approved document folders outside the installation directory.

If mDNS is unavailable, the discovery response uses the explicit listener address. Newly issued and refreshed server certificates include the CA’s authority key identifier so strict X.509 verification works without changing trust roots. A refresh preserves the CA and server keys.

On a failed frame request or a three-second snapshot timeout the reference controller clears the image and hides input controls. It can resume on a fresh frame until expiry. On receipt of the host response, the browser starts a timer from `expires_in_seconds` to clear the session even if disconnected. Rounding and response transit time can put that timer slightly past the host cutoff, which the agent enforces independently. A rejected snapshot ends polling and triggers best-effort cleanup. To verify restart invalidation, check the old session’s authenticated 409 response before that automatic stop request.

## Unified AIVA presentation

`main.dart` passes the existing agent state and callbacks to the header and session strip. A failed status read still blocks code creation and approval but leaves the existing stop command available. The Settings key preserves the current form across inserted request rows.

`graphite.dart` defines the monochrome surfaces, focus states, segmented navigation, badges and device rows. The selected destination and Workflow mode stay with their respective parents. `PageLink` reads the reduced-motion setting; a change of selection animates only the button presentation. The [Pixelify Sans font](https://github.com/google/fonts/tree/main/ofl/pixelifysans) and SIL Open Font License ship in `assets/fonts`. Segoe UI keeps editable values and descriptions legible.

The viewer is vertically centered beside the computer details. An extra line in the name or address can move it, as can a taller request or screen-access strip above it. `computer()` checks the available width in both styles before switching to the display font or decorated address, and keeps the original address layout when the text scaler differs from normal. Highlighted notices keep the original heading and icon dimensions, while the Screen access title keeps its original style and line height.

`test/unified_test.dart` checks the viewer's placement with Flutter's test font for pending requests, active and pending screen sessions, status-poll errors and enlarged text, as well as the address fallback and week layout during resizing. `test/header_test.dart` loads the bundled Pixelify Sans and checks long names and header height in both connection modes. Keep the font test separate so loading the font cannot affect the fallback typography used by the layout tests. Compare the native viewer region of two packaged builds using the same window size, DPI, focus and pose. The Overview canvas and viewer gradient retain their original values.

The dashboard captures the agent generation before polling or opening a revocation dialog. It discards a late response or confirmation if the generation has changed. Changing pages is separate: a visited page retains its draft but loses keyboard focus while hidden. The dashboard restores its scroll position after layout so the offset can be clamped to the new page height.

### Device and planner boundaries

`DevicesPane` uses the controller ID rather than its display name. The dashboard owns the code expiry timer, request decision, screen stop and revocation. Both access views use the loopback endpoints. Unknown session state does not imply an idle session. Pairing does not grant an active screen session.

`PlannerClient` uses a separate executable, inherited pipes and version 1 JSON lines with request IDs. `recover` opens only an existing database. `snapshot` also initializes a new store. `parse` and `propose` return drafts, never a write. `save`, `complete`, `reopen`, `delete`, `hours`, `apply`, `snooze` and `dismiss` check a base revision inside a SQLite transaction. A bounded history recognizes duplicate request IDs. The private `.planner` directory is excluded even when supplied as a direct share. The payload is encrypted before reaching SQLite. Backups require the original Windows user's DPAPI context. A shared Windows login is not a separate identity for each household member.

The calendar zone starts from Windows. Store UTC seconds and format wall times for editing. Reject repeated and nonexistent local times. Deadlines, scheduled starts and reminders are independent. Completing a task cancels its occurrence, and snoozing replaces the occurrence ID. The coordinator checks due work at startup, on resume, at minute boundaries and at the next alarm. Closing the app stops delivery until it reopens.

SciPy loads at the first scheduling request before the worker waits for more input; loading NumPy for the first time on another thread during a blocking Windows stdin read can stall it. The solver uses 15-minute candidate starts, exact durations, fixed intervals, precedence and a two-second MILP limit. It minimizes weighted late minutes (1/2/4), then movement and earlier placement. At most 20 open unpinned items enter a proposal. It expires after five minutes or a revision change. Apply uses the worker's saved proposal, independently verifies all intervals and dependencies and commits the whole plan or nothing. The UI's process timeout is independent of the screen-stop action.

#### Planner request and reminder identity

Each UTF-8 request, including its newline, must fit in 64 KiB. The worker reads one extra byte to detect oversized lines. Its output lock keeps replies from interleaving, while the proposal lock limits computation to one suggestion at a time. The client matches replies by request ID rather than arrival order.

`Store.change` checks the last 64 mutation receipts before checking the revision. A replay with the same request ID returns the current snapshot and the recorded selection, even though the original write advanced the revision. A new request with an old revision fails.

A reminder occurrence identifies a particular alert, not the task. If someone snoozes or dismisses an alert while editing the task, saving an untouched reminder field keeps that newer decision. The store preserves the exact saved timestamp when the displayed minute is unchanged, so editing a title does not round off snooze seconds.

### PiCar-X viewer

The model was constructed from front, side and overhead product photography for [B0CGLPF29H](https://www.amazon.ca/dp/B0CGLPF29H) and the [manufacturer's gallery](https://www.sunfounder.com/products/picar-x). Proportions, electronics, wiring and concealed surfaces are estimates. Use it for presentation, not dimensional CAD or hardware identification.

`Computer/windows_app/tool/picar.py` constructs the mesh and bakes ambient occlusion with ray queries. To revise the model, install `numpy scipy shapely mapbox-earcut embreex` in a separate Python 3.11 environment and run the script. The normal Windows build only needs the resulting `assets/picar.mesh.zlib`. The decompressed payload is two little-endian 32-bit counts, 16-byte vertices (position at 200 units per model millimetre, normal, brightness, reflectance and occlusion), then 32-bit indices. `app.rc` embeds the mesh and HLSL in the executable. The PNG fallback is a render of the default pose.

The runner must register the texture **after** `FlutterDesktopViewControllerCreate`. Earlier registration can return an ID but leave the first frame blank. `picar.dart` updates yaw, pitch, zoom and pan via `aivaPiCar`. The renderer snapshots the latest pose under a mutex, fits the perspective projection and draws the contact shadow and depth-tested model with four samples per pixel. Flutter receives a transparent 996 × 764 RGBA texture. Rendering uses Direct3D 11 hardware, then Windows software rendering (WARP) if initialization fails. If the viewer is unavailable, Flutter uses the PNG. No idle animation, robot commands or network requests are involved.

`test/picar_test.dart` verifies input inside a scrolling parent. Also check the packaged app on Windows: open Overview, check the initial model, drag to the rear and underside, zoom, reset, shrink to compact width and restore. The Flutter test environment alone cannot exercise native texture registration.

## Trust and lifecycle

One process owns one active pairing code and pending request. Creating another code invalidates the old request. A correct code grants a temporary claim ticket only. The monitor checks the loopback peer and host; changes require the exact origin and local header. On approval the claim creates a controller in SQLite and returns an HttpOnly cookie. Only the hash persists on the server. Restarting keeps the agent ID and approved controllers, but discards pending requests and screen sessions.

Screen access requires a separate Windows prompt. View-only sessions cannot accept input or be upgraded in place. The asynchronous approval deadline also applies if the native dialog fails to dismiss. Revocation or stop cancels a pending decision. The agent checks session ownership before and after capture, and serializes input with stopping. Desktop lock detection fails closed. Unicode text uses paired UTF-16 events and the complete Windows INPUT union size, without touching the clipboard.

Files are off unless explicitly configured. The agent rejects hidden paths, traversal, alternate drive syntax and links inside approved roots. Only approve directories under the local owner's control. mDNS is optional; when unavailable the serving agent is still selectable directly.

## Evidence and limits

`tests/test_https.py` exercises two real TLS server lifetimes using fresh credentials and temporary data. `tests/browser_smoke.py` uses separate desktop and phone-sized browser contexts and checks expiry countdowns with simulated controller clocks ahead of and behind the host. Native key delivery, desktop capture and consent in automated tests use isolated substitutes where necessary. Test the actual Mobile and Raspberry Pi clients against the API before claiming interoperability. No phone or hardware result is implied by the automated suite.
