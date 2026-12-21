# AIVA Connect API v1

The API is the reuse boundary between the Windows agent and later AIVA clients (including a Raspberry Pi/MCP adapter). It is versioned under `/api/v1`, uses JSON for commands/results, and is intentionally independent of the phone UI.

## Authentication and trust

- The Windows user creates a one-use, five-minute pairing code locally and approves the request in the AIVA Connect desktop window or compatibility monitor `/host`. The approved phone claims a random session credential in an HttpOnly, SameSite=Strict cookie. Authenticated endpoints also accept `Authorization: Bearer <credential>`.
- Credential material is stored hashed in the local SQLite database. Credentials expire after 60 days and can be individually revoked.
- LAN binding requires HTTPS. No CORS origins are enabled. Screen access additionally requires an explicit local Windows approval for each time-limited session.
- The UI's browser cookie is same-origin. A future Pi client should use the bearer scheme and store its credential in a platform secret store, not in source/config plaintext.

## Integration with other modules

The Computer agent owns its own HTTPS origin (default TCP 8765), `/static`, `/host` and `/api/v1`. Do not mount unrelated apps on that origin: the controller service worker has root scope. Choose a different port with `Start-Aiva.ps1 -Port <port>` when needed. Discover `_aiva-agent._tcp.local.` (TXT `id`, `name`, `scheme`, `version`) or configure the HTTPS base URL. Discovery is optional, not authentication. Require a trusted certificate and verify `GET /api/v1/health` reports `service: aiva-control-agent`. Treat `device_id` as the agent identity and `/me.id` as the paired controller identity. These IDs are different.

Native clients need a persistent HTTPS cookie jar for pairing. POST `/api/v1/pair` with `{"controller_name":"My phone","code":"<eight digits>","permissions":["system.read"]}`. Keep the code a string including leading zeros. A 202 response contains `ticket` and `expires_in_seconds`. Poll `/api/v1/pair/claim` with `{"ticket":"<ticket>"}` about once per second until 200, 410, or expiry. Approval happens on the laptop. The 200 response sets `aiva_session` via Set-Cookie, not a JSON token field. A native client can reuse the cookie or send its value as a bearer credential over HTTPS to that agent only. Never log tickets, cookies or screen session IDs. On 401, clear the invalid credential and request pairing again. A 403 needs permission or consent, not repeated retries.

Use `/files/roots` IDs, not Windows paths. `/files` returns `entries`, `offset`, `limit` and `total`; advance by `limit` until `offset + limit >= total`. The desktop session request may wait up to 60 seconds for laptop consent; set the client timeout higher. Use the returned `session_id` for snapshots and input. Session `expires_at` is Unix seconds on the host. The response also includes `expires_in_seconds`, the host-computed remaining grant duration at response time, rounded up to whole seconds. Use that relative duration for a controller countdown starting when the response is received. The host independently enforces the exact `expires_at` deadline. Stop the old session before switching from viewing to control. This API is not an implementation of the future robot or Mobile module; the teams still need to verify their clients against these endpoints.

## Endpoints

| Method | Route | Permission | Purpose |
|---|---|---|---|
| `GET` | `/api/v1/health` | Public | Minimal service/version health |
| `GET` | `/api/v1/devices/discover` | Public on the local network | AIVA agents found through mDNS |
| `POST` | `/api/v1/pair` | One-use local pairing code | Request access and receive a temporary claim ticket (202) |
| `POST` | `/api/v1/pair/claim` | Temporary claim ticket | Pending (202) or issue a paired session cookie once approved (200) |
| `GET` | `/api/v1/me` | Paired controller | Current controller identity and permissions |
| `GET` | `/api/v1/agent` | Paired controller | Agent network state and caller's permissions |
| `GET` | `/api/v1/local/pairing` | Windows loopback only | List phones and the pending pairing request |
| `POST` | `/api/v1/local/pairing/code` | Windows loopback only | Issue a one-use code |
| `POST` | `/api/v1/local/pairing/{id}/decision` | Windows loopback only | Approve or decline the pending request |
| `DELETE` | `/api/v1/local/controllers/{id}` | Windows loopback only | Revoke a paired controller |
| `DELETE` | `/api/v1/me` | Paired controller | Revoke this controller and clear its cookie |
| `GET` | `/api/v1/system` | `system.read` | Windows version, CPU/RAM, local network, and storage totals |
| `GET` | `/api/v1/files/roots` | `files.read` | Configured read-only roots |
| `GET` | `/api/v1/files?root_id=...&path=...` | `files.read` | List a bounded page of safe files/folders |
| `GET` | `/api/v1/files/download?root_id=...&path=...` | `files.read` | Download one regular file under an approved root |
| `POST` | `/api/v1/desktop/session` | `screen.view` | Request a local-approved view session; body `{ "enable_control": false }` |
| `GET` | `/api/v1/desktop/snapshot?session_id=...` | `screen.view` + active session | One JPEG desktop frame; includes screen/frame dimensions in headers |
| `POST` | `/api/v1/desktop/input?session_id=...` | `screen.control` + active control session | Validated normalized pointer, key, or text action |
| `DELETE` | `/api/v1/desktop/session` | Paired controller | End the caller's screen session |
| `GET` | `/api/v1/local/desktop/status` | Windows loopback only | Local session monitor status |
| `POST` | `/api/v1/local/desktop/stop` | Windows loopback only | Immediately stop any active screen session |

`/host` is a local-only Windows monitor page. Local mutations require the exact monitor origin and the `X-AIVA-Local: 1` header. This page manages phone pairing and can stop a pending or active screen session.

`POST /api/v1/pair` accepts `controller_name`, an eight-digit `code`, and a list chosen from `system.read`, `files.read`, `screen.view`, and `screen.control`. `screen.control` requires `screen.view`. Send the returned `ticket` in the JSON body of `/api/v1/pair/claim`. Stop polling after a 200 or 410. Keep the ticket private. Existing controllers keep their regular permissions, but the old `pair.manage` permission and phone-side management routes have been retired.

The desktop input body is strict and rejects unknown fields. Actions are `move`/`click`/`scroll` with normalized `x` and `y` coordinates, `key` with an allowed key name, or `type` with bounded text. Input is accepted only during a locally approved session. Locked Windows desktops fail closed.

## Error behavior

- `401`: not paired, invalid, expired, or revoked credential / bad pairing code.
- `403`: requested permission is not granted or local screen approval was declined.
- `404`: missing/out-of-root file path (intentionally does not disclose host paths).
- `409`: no active screen session, conflicting controller, locked desktop, or invalid session transition.
- `410`: pairing code expired or pending pairing was denied, expired, or superseded.
- `429`: too many pairing attempts from the same network source.

## Versioning

Keep future changes backward-compatible within `/api/v1`; add optional fields or new routes. Breaking changes should use `/api/v2`. The API does not promise internet/WAN reachability or WebRTC-quality screen streaming in this initial version.
