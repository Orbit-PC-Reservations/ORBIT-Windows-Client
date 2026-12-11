# ORBIT Windows Client

The official Windows workstation agent for [ORBIT Server](https://github.com/Orbit-PC-Reservations/ORBIT-Server).

ORBIT Windows Client connects managed Windows PCs to an ORBIT Server. It provides one-time device enrollment, workstation heartbeats, ORBIT user sign-in, reservation selection, and a server-authoritative session countdown.

> **Development status:** Early functional client, not a locked-down Windows kiosk or production Windows service. Do not deploy it on public/shared PCs until Windows kiosk lockdown, installer/service integration, operational recovery, and end-to-end testing are complete.

## Requirements

- Windows 10 or Windows 11
- Node.js 22 LTS or newer
- An ORBIT Server with the Windows Client API enabled

## Development

```powershell
npm test
npm start
```

The local kiosk screen listens on `http://127.0.0.1:4317` by default. Open the URL shown in the terminal.

## Configuration

Copy `.env.example` to `.env` if you need to override defaults.

| Variable | Default | Purpose |
| --- | --- | --- |
| `ORBIT_SERVER_URL` | `http://127.0.0.1:3000` | ORBIT Server base URL |
| `ORBIT_DEVICE_ID` | unset | Optional development override |
| `ORBIT_DEVICE_TOKEN` | unset | Optional development-only token override |
| `ORBIT_CREDENTIAL_FILE` | `%LOCALAPPDATA%\\ORBIT\\device-credentials.dpapi` | Windows DPAPI-protected device credentials |
| `ORBIT_CLIENT_HOST` | `127.0.0.1` | Local UI bind address (loopback only) |
| `ORBIT_CLIENT_PORT` | `4317` | Local UI port |
| `ORBIT_HEARTBEAT_INTERVAL_MS` | `30000` | Heartbeat interval |
| `ORBIT_REQUEST_TIMEOUT_MS` | `10000` | API request timeout |

Do not commit `.env` or share device tokens. On Windows, enrolled device credentials are encrypted with DPAPI for the Windows user running the client. Moving the encrypted file to another Windows user or PC will not make it usable.

## First-time workstation setup

1. In the ORBIT Server dashboard, add a computer and add a user.
2. Open the user row's **Set password** action and set an ORBIT password of at least 12 characters.
3. Create a reservation for that user and assign it to the workstation.
4. In the computer row, choose **Pair device** and copy the one-time code (valid for 10 minutes).
5. Start this client on the Windows workstation and open the local URL shown in the terminal.
6. Enter the pairing code. The device token is stored using Windows DPAPI.
7. Sign in with the ORBIT username/password and start the assigned reservation.

## Current capabilities

- One-time device enrollment; pairing codes are single-use and expire.
- Windows DPAPI-protected device token storage.
- Authenticated API requests and HTTPS enforcement for non-loopback server URLs.
- Workstation heartbeat and online/maintenance status reporting.
- ORBIT user sign-in and assigned reservation listing.
- Reservation-bound session start/end.
- Live session countdown and server-side expiry checks.
- Loopback-only kiosk UI with same-origin checks and restrictive browser security headers.
- Automated tests and CI on Windows and Ubuntu.

## Security and limitations

- Device tokens are sent only in the Authorization header.
- The local UI binds to loopback and exposes no remote administration endpoint.
- Server session expiry is authoritative; when the server reports no active session, the kiosk UI returns to sign-in.
- This version does **not** lock Windows, log off a Windows account, or prevent users from switching away from the local UI. Do not treat the current UI as a security boundary or deploy it as a public kiosk yet.
- Remote ORBIT Server access must use HTTPS. The server refuses non-loopback binding unless TLS is configured.
- No Windows user accounts are created or modified.

## Matching server API

The server-side implementation is developed in [ORBIT-Server](https://github.com/Orbit-PC-Reservations/ORBIT-Server). It provides device enrollment, heartbeats, user authentication, assigned-reservation lookup, and session lifecycle endpoints.

## License

No license has been declared for this repository yet. Do not assume this project is licensed for redistribution until the repository owner adds the appropriate license.
