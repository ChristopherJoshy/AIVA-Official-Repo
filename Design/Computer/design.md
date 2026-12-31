# AIVA Connect — Windows agent interface

## Windows desktop

The Flutter window in [windows_app/lib](../../Computer/windows_app/lib/) uses the Unified AIVA monochrome design. Use the bundled Pixelify Sans for the wordmark, headings, navigation, status and counts, Segoe UI for body text and controls, and Consolas for the selectable computer URL. Preserve the existing Graphite Overview canvas (`#141414`), viewer and header/footer (`#101010`). Other destinations use `#121212`; use `#171717` for the screen strip and navigation, `#1D1D1D` for panels, `#262626` for selected rows, `#363636` for dividers, `#F3F3F3` for display text and `#B1B1B1` for supporting text.

At the 960 × 814 reference size, the 75-unit header and compact session strip sit above a two-part identity area: computer name (40), status, URL and commands on the left; the interactive PiCar-X on the right. Keep 57% of the available width for the viewer, capped at 498. Pairing and paired devices use 21-unit headings, 38-unit icon tiles and rounded rows. The centered Overview caps at 1120 logical pixels, Settings at 900. Horizontal insets reduce from 42 to 22 below 720. Hide the viewer below 600 available content units or with enlarged type above 20 for a 15-unit label; wrap controls and scroll vertically. Pin screen status when height is at least 540 and the same text-size threshold allows it; otherwise include it at the top of the scroll area. Keep pending requests and errors above the current page. The footer states what closing the window does.

The [bundled model](../../Computer/windows_app/assets/) depicts the assembled [SunFounder PiCar-X](https://www.sunfounder.com/products/picar-x) from [ASIN B0CGLPF29H](https://www.amazon.ca/dp/B0CGLPF29H) in monochrome. Show the camera and twin transducers facing left in a three-quarter view, with white ten-spoke front and five-spoke rear wheels, treaded tires, silver brackets, exposed electronics and spiral wiring. The model is a visual reconstruction, not a detected or connected device. Keep the 498:382 frame over the radial wash with a soft contact shadow and no automatic motion.

Drag for 360° orbit and ±90° tilt; wheel or pinch for 0.75–3× zoom; Shift-drag to pan while magnified. A small bottom hint switches to pan and zoom percentage when enlarged and hides during drag. After a change show a reset button at bottom right. Double-click or Home also resets. Support arrows and +/− when focused. If native rendering is unavailable, show a still of the opening pose without controls.

- **Overview**: computer name and selectable address, explicit network switch and agent stop, one-time pairing code, named device list with permissions and confirmed revocation. Beside the viewer, use the original Segoe UI layout for names or addresses that would wrap in either style, and keep the original address layout when text scaling differs from normal. Retain 19-unit Segoe UI headings and standard icons for incoming requests and errors above the viewer. Keep the Screen access title in its original Segoe UI style so stacking preserves the strip height.
- **Pairing request**: show the requester's name and permissions before approval. Decline remains available while an approved request awaits claim.
- **Screen access**: idle, pending, view or control mode; show expiry and the stop action during sharing. Windows handles consent independently.
- **Settings**: display name, port, read-only folder picker and removal, save and restart, certificate creation or renewal and public CA path. Show actionable startup and network errors. Closing the window ends access.

## Unified AIVA workspace

Place Overview, My Workflow and Devices & Access in a rounded group between the wordmark and the connection indicator. Keep Settings beside the indicator. Hide link icons before collapsing to the compact menu. Use a light selected segment with dark text, a contrasting keyboard focus ring and a 150 ms transition that respects reduced motion. Keep one global screen strip, code, request, error area and footer. Preserve drafts and page scroll positions across switches. Keep Stop screen access, Stop agent and Revoke individually labelled.

Use a 32-unit title with a single action opposite it, 24 for the compact Workflow heading. Below 820 usable units or above 20 scaled units for a 15-unit label, stack list and detail with Back. Otherwise split them with a fine vertical rule and 28–31 units each side. Mark selection with a raised, outlined row and a short light edge. Use radii of 10 for inputs and buttons, 12 for panels and 14 for navigation groups. Place display name and port side by side when space allows. Group the restart warning with Save and restart.

- **Devices & Access**: pair action, registered controller count, last recorded contact and neutral device rows on the left. Show pairing date, permission requests, separate consent explanation and confirmed revoke on the right. Distinguish stopped, unavailable, empty and waiting states. Never use last contact as presence.
- **My Workflow**: New task, date and open count; segmented Today, Tasks, Schedule and Reminders with search. Use a time and completion control beside each task and text badges for overdue, blocked or due items. Show selected details, timing and dependencies on the right. Edit inline, review text suggestions and confirm deletion. Schedule presents seven days in one row or two at larger text sizes, working hours, selectable work and before/after proposals. Reminders can be opened, snoozed or dismissed from any page. Store only real user-entered tasks; show concise empty states.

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
