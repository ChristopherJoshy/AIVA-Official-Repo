# AIVA Connect — Windows agent interface

## Windows desktop

The Flutter window in [windows_app/lib](../../Computer/windows_app/lib/) uses the Graphite desktop design. Use Segoe UI on `#141414` with `#101010` header and footer, `#191919` session strip, `#202020` raised controls, `#373737` rules, `#F5F5F5` primary text and `#B8B8B8` secondary text. A light filled button emphasizes the primary action. Text and icons distinguish stopping screen access, stopping the agent and revoking a phone. The header pairs the hub mark with AIVA Connect, Connecting, Stopped, Local only or Wi-Fi enabled and the Settings/Overview switch.

At the 960 × 814 reference size, the 75-unit header and compact session strip sit above a two-part identity area: computer name (40), status, URL and commands on the left; the interactive PiCar-X on the right. Pairing and paired devices are divided by horizontal rules with 19-unit headings. The centered Overview caps at 1120 logical pixels, Settings at 900. Horizontal insets reduce from 42 to 22 below 720. Hide the viewer below 600 available content units or with enlarged type above 20 for a 15-unit label; wrap controls and scroll vertically. Pin screen status above both pages when height is at least 540 and the same text-size threshold allows it; otherwise include it at the top of the scroll area. Keep pending requests and errors above either page. The footer states what closing the window does.

The [bundled model](../../Computer/windows_app/assets/) depicts the assembled [SunFounder PiCar-X](https://www.sunfounder.com/products/picar-x) from [ASIN B0CGLPF29H](https://www.amazon.ca/dp/B0CGLPF29H) in monochrome. Show the camera and twin transducers facing left in a three-quarter view, with white ten-spoke front and five-spoke rear wheels, treaded tires, silver brackets, exposed electronics and spiral wiring. The model is a visual reconstruction, not a detected or connected device. Keep the 498:382 frame over the radial wash with a soft contact shadow and no automatic motion.

Drag for 360° orbit and ±90° tilt; wheel or pinch for 0.75–3× zoom; Shift-drag to pan while magnified. A small bottom hint switches to pan and zoom percentage when enlarged and hides during drag. After a change show a reset button at bottom right. Double-click or Home also resets. Support arrows and +/− when focused. If native rendering is unavailable, show a still of the opening pose without controls.

- **Overview**: computer name and selectable address, explicit network switch and agent stop, one-time pairing code, named device list with permissions and confirmed revocation.
- **Pairing request**: show the requester's name and permissions before approval. Decline remains available while an approved request awaits claim.
- **Screen access**: idle, pending, view or control mode; show expiry and the stop action during sharing. Windows handles consent independently.
- **Settings**: display name, port, read-only folder picker and removal, save and restart, certificate creation or renewal and public CA path. Show actionable startup and network errors. Closing the window ends access.

## Graphite workspace

Extend the existing 75-unit header with Overview, My Workflow and Devices & Access in that order, a two-unit selected underline, then the live connection indicator and Settings. Collapse the links into a navigation menu when space is limited. Keep one global screen strip, code, request, error area and footer across all four destinations. Preserve draft text and page scroll positions across switches. Keep Overview controls in place.

Use a 30-unit title with a single action opposite it. Below 820 usable units or above 20 scaled units for a 15-unit label, stack list and detail with Back. Otherwise split them with a fine vertical rule and 28–31 units each side. Mark selection with a raised, outlined row and a short light edge. Use the existing neutral palette, focus cues, section text and button geometry.

- **Devices & Access**: pair action, registered controller count, last recorded contact and neutral device rows on the left. Show pairing date, permission requests, separate consent explanation and confirmed revoke on the right. Distinguish stopped, unavailable, empty and waiting states. Never use last contact as presence.
- **My Workflow**: New task, date and open count; underlined Today, Tasks, Schedule and Reminders with search. Use a time and completion control beside each task. Show selected details, timing and dependencies on the right. Edit inline, review text suggestions and confirm deletion. Schedule presents seven days, working hours, selectable work and before/after proposals. Reminders can be opened, snoozed or dismissed from any page. Store only real user-entered tasks; show concise empty states.

## Reference web controller and browser monitor

The bundled reference client and monitor share [app.css](../../Computer/aiva_control/web/app.css), including the color variables, typography, spacing, responsive breakpoints and control states. [Application icons](../../Computer/aiva_control/web/icons/) and the [manifest](../../Computer/aiva_control/web/manifest.webmanifest) ship with the agent so installation needs no external asset service.

| Surface | Required interaction |
| --- | --- |
| Nearby devices | Show network status, refresh, select one available computer, then continue. A different agent opens at its HTTPS origin. |
| Pair device | Eight digits, permission choices, error and waiting states, cancel/back. Control requires view. No controller-side approval. |
| Connection | Computer, network, controller details, permission summary and Forget device. Connected views use desktop feature navigation or the mobile bottom navigation. |
| Files | Approved folder selector, Up, breadcrumb, folders, download links, Previous/Next when needed. Include empty, loading, missing permission and error states. No writes. |
| System | Device and OS details, memory, network status, storage progress and refresh. |
| Screen | Idle permission state, optional control toggle, Windows approval wait, image, session mode and stop. Only control sessions allow taps, text and quick keys. Stop on leaving the screen or hiding the page. |
| Laptop monitor | Separate loopback page for generating codes, reviewing requested permissions, accepting or declining, revoking controllers and stopping pending or active screen sessions. |

The service worker caches only the controller shell. The separate workflow prototype is not an agent feature.
