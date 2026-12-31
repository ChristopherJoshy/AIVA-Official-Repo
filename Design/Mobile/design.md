# Mobile — Open Design Specification

## 1. Aesthetic Direction & Principles

AIVA Connect is a precision instrument for phone-to-phone screen sharing, control, approved file access, and on-device assistance over local Wi-Fi. The visual language is editorial and monochrome: neutral grays only, heavy grotesk headlines, monospaced data and labels, ruled grid sections, square geometry, and zero decorative effects.

- **No accent color:** state is communicated with shape, weight, outline, pattern, and explicit text.
- **No fabricated data:** device names, file names, counts, battery levels, latency, timestamps, model accuracy, pairing digits, timer values, and generated steps appear only when supplied by the app. Static states use honest loading, empty, unavailable, or unset displays.
- **No rounded-card language:** corner radius is `0` or `2px`; no pills, gradients, blur, glass, decorative shadows, emoji, stock illustrations, or external assets.
- **Signature texture:** an ordered-dither dot field built from an inline SVG mask, used only in empty, waiting, loading, and connection-loss surfaces.
- **Safety is visible:** the controlled phone shows Sharing, Being viewed, or Being controlled and keeps Stop sharing in reach. Consent is explicit. Files are read and download only. Assistant steps require per-step approval.

## 2. Design Tokens

### Typography

- Heading and body: system grotesk stack (`ui-sans-serif`, `system-ui`, `Segoe UI`, `Roboto`, `Helvetica Neue`, `Arial`). No downloaded fonts.
- Codes, addresses, labels, countdowns: system monospace stack.
- Scale: `12 / 14 / 16 / 20 / 28 / 40` px. Fluid roles bridge adjacent steps with `clamp()`: body `14–16`, lead `16–20`, subhead `20–28`, title `28–40`.
- Display headings are 800–900 weight, uppercase, tight tracking; mono labels are 12px, 600–700 weight, tracked, uppercase.

### Color and themes

Dark theme is the base. Light theme follows `prefers-color-scheme: light` or `[data-theme="light"]`.

| Semantic token | Dark | Light |
| :--- | :--- | :--- |
| Background / ink | `#0A0A0A` | `#F5F5F5` |
| Surface | `#141414` | `#EBEBEB` |
| Raised | `#202020` | `#DFDFDF` |
| Rule | `#373737` | `#C8C8C8` |
| Muted text | `#8A8A8A` | `#5E5E5E` |
| Secondary text | `#B8B8B8` | `#474747` |
| Primary text | `#F5F5F5` | `#0A0A0A` |

Light muted is darkened from the literal inversion of `#8A8A8A` to keep at least 4.5:1 contrast on `#DFDFDF`. Inverse slabs swap the text and background roles.

### Spacing, grid, shape, motion

- 4-point spacing tokens: `4, 8, 12, 16, 20, 24, 32, 40, 48, 64, 80` px. Macro spacing and gutters use `clamp()` on the same 4-point values.
- 4-column grid under 600px, 8 columns from 600px, 12 columns from 820px; content max width 1120px. Remote is full-bleed at every size.
- Touch targets are at least `48×48px`; focus rings are a visible 2px outline with 2px offset.
- Motion uses only `120ms` and `180ms`, linear or sharp ease-out `cubic-bezier(0.2, 0.8, 0.2, 1)`. No bounce. Reduced motion removes transitions.

### Shared components

Masthead, ruled sections, square stamps, state glyphs, inverse primary buttons, outlined secondary buttons, dashed disabled controls, checked square toggles, code slots, dither boxes, notices, trust blocks, and the robot viewer live in `AIVA-Connect/tokens.css`. Inline SVG icons use a 24px grid with square caps.

## 3. Core Flows & States

Each screen lives in `Design/Mobile/AIVA-Connect/` as a standalone HTML file. Screen states switch with CSS only; the single shared script `assets/robot-viewer.js` powers the 360° robot plate on Start and the launcher and nothing else. `index.html` is the launcher. Every screen contains loading, empty, error, offline (no Wi-Fi), and permission-missing state panels. A state panel is shown with a fragment hash such as `host.html#offline`.

### Robot plate (Start and launcher)

- The robot model (`assets/robot-model.webp`) is composited on `#0A0A0A`, so its background is black in both themes. The plate frame stays `#0A0A0A` with a ruled border, and the caption on the plate uses `#B8B8B8`.
- The plate is a 360° turntable. Dragging horizontally rotates the card around its vertical axis at 0.75° per pixel; the reverse face shows the same image. Release adds a short inertia glide unless reduced motion is requested.
- Each stage is a focusable slider (`role="slider"`, `aria-valuemin="0"`, `aria-valuemax="359"`, `aria-valuenow`, `aria-valuetext`). Arrow keys rotate 15°, and Home or double-click resets to `000°`.
- The stage uses a fixed `-10deg` perspective tilt, `touch-action: pan-y` so vertical scrolling is never blocked, `grab`/`grabbing` cursors, and a `000°` tabular readout overlay. Dragging bypasses transitions; keyboard steps use the 180ms ease-out.
- Without JavaScript the plate falls back to the static front-facing image, caption `ROBOT MODEL` / `AIVA / 01`, and no hint or readout.

### Screens

1. **Start (`start.html`):** Wi-Fi readout, black robot plate with 360° pointer rotation, Host and Control role rows. States: ready, checking, nothing to resume, network check error, Wi-Fi off, local-network permission missing.
2. **Host (`host.html`):** persistent Sharing rail, eight code slots, expiry readout, View/Control/Files choices, and a fixed Stop sharing dock. Default active share is waiting for approval; additional viewing and controlled states show the active mode explicitly. Required states cover starting, not sharing, start error, Wi-Fi lost, and screen-capture permission missing.
3. **Consent sheet (`consent.html`):** bottom sheet over an inert Host context naming the requesting device where available, requested permissions, Decline, Approve once, and Approve for 5/15/30 minutes. States: pending, checking, no pending request, expired/error, Wi-Fi lost, permission missing.
4. **Nearby (`nearby.html`):** network strip, refresh, eight-digit code entry, and device results. No sample devices exist, so the default is the exact empty copy “No devices found on this network.” Additional states: searching, search error, Wi-Fi off, local-network permission missing.
5. **Remote (`remote.html`):** full-bleed stage, top session banner with View or Control and End session, visible crosshair pointer, bottom console with Tap/Hold/Drag/Scroll modes, Back/Home/Recents keys, and text entry. Default is waiting for the first frame. Connection lost freezes the stage, labels it “Connection lost,” and disables all input. Also View-only, establishing, stream error, Wi-Fi lost, and host permission-missing states.
6. **Files (`files.html`):** read-only session context, breadcrumb, approved folders, file rows with download, and permanent read-only notice. Default is an empty folder; additional no-approved-folders, loading, error, Wi-Fi lost, and Files-permission-missing states.
7. **Assistant (`assistant.html`):** on-device model status (Loading, Ready, Unavailable), command field, and proposed-step gate with per-step Approve and Skip. Default is Ready with no proposals. Loading shows a proposal skeleton with disabled Approve/Skip. Also model loading, model unavailable, proposal error, Wi-Fi lost, and Control-permission-missing states.
8. **Settings (`settings.html`):** device-name input, network status, permissions summary, remembered devices, Forget device confirmation dialog, and state panels for loading, empty/no saved devices, load error, Wi-Fi off, and local-network permission missing.

### Connection and presence language

- “Online” is never used as presence.
- Use “Connection active,” “Connection lost,” “Sharing,” “Being viewed,” “Being controlled,” or “Not connected.”
- “Last confirmed” may only appear with a real timestamp from the app; static states do not display fabricated times.

### Responsive contract

Validate at `360×800`, `390×844`, `430×932`, `600×960`, and `820×1180`. Primary target is `390×844`. One adaptive layout serves every width; Remote stays full-bleed. No horizontal overflow at any validated size.

### Accessibility contract

- Minimum 4.5:1 text contrast in both themes.
- Every icon-only control has an accessible name; inputs have persistent labels.
- Touch targets at least 48×48px.
- Session changes use status live regions; connection loss and errors use alert semantics; loading panels use `aria-busy`.
- The consent sheet uses dialog semantics with an inert, hidden background.
- No essential information depends on color or pointer precision.
