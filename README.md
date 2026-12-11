# ORBIT Windows Client

The official Windows workstation agent for [ORBIT Server](https://github.com/Orbit-PC-Reservations/ORBIT-Server).

ORBIT Windows Client connects managed Windows PCs to an ORBIT Server. It is designed to provide workstation identity, server connectivity, user sign-in, reservation validation, session countdowns, and safe session expiry handling.

> **Development status:** Initial foundation. This repository is still an early workstation application, not a locked-down Windows kiosk or production Windows service. Do not deploy it on public/shared PCs until Windows kiosk lockdown, installer/service integration, operational recovery, and end-to-end testing are complete.

## Requirements

- Windows 10 or Windows 11 (target platform)
- Node.js 22 LTS or newer
- An ORBIT Server instance with the Windows Client API enabled

## Development

```powershell
npm install
npm test
npm start
```

The local status page listens on `127.0.0.1:4317` by default. It is intentionally loopback-only.

## Configuration

Copy `.env.example` to `.env` and configure:

| Variable | Default | Purpose |
| --- | --- | --- |
| `ORBIT_SERVER_URL` | `http://127.0.0.1:3000` | ORBIT Server base URL |
| `ORBIT_DEVICE_ID` | unset | Device ID issued during enrollment |
| `ORBIT_DEVICE_TOKEN` | unset | Device bearer token (development only) |
| `ORBIT_CLIENT_PORT` | `4317` | Local status UI port |
| `ORBIT_HEARTBEAT_INTERVAL_MS` | `30000` | Device heartbeat interval |
| `ORBIT_REQUEST_TIMEOUT_MS` | `10000` | API request timeout |

Do not commit `.env` or share device tokens. Production credential storage will use Windows-protected storage; environment variables are only a development bootstrap.

## Current scope

- Node.js workstation agent foundation.
- Strict configuration validation.
- Authenticated API transport with request timeouts.
- Heartbeat loop with bounded retry behavior.
- Local status page bound to loopback.
- Unit tests using Node's built-in test runner.

## Planned integration contract

The matching server-side implementation provides device enrollment and these authenticated routes:

- `POST /api/device/heartbeat`
- `POST /api/device/session/start`
- `POST /api/device/session/end`
- `POST /api/device/user/login`
- `GET /api/device/session`

The client must fail closed when it cannot validate a session: it will never invent an offline authorization or extend an expired session locally.

## First-time workstation setup\n\n1. In the ORBIT Server dashboard, add a computer and add a user.\n2. Open the user row's **Set password** action and set an ORBIT password of at least 12 characters.\n3. Create a reservation for that user and assign it to the workstation.\n4. In the computer row, choose **Pair device** and copy the one-time code (valid for 10 minutes).\n5. Start this client on the Windows workstation and open the local URL shown in the terminal (normally `http://127.0.0.1:4317`).\n6. Enter the pairing code. The device token is stored using Windows DPAPI for the current Windows user.\n7. Sign in with the ORBIT username/password and start the assigned reservation.\n\n## Security notes

- Device requests use HTTPS outside local development.
- Device tokens are sent only in the Authorization header.
- The local UI binds to loopback and exposes no remote administration endpoint.
- No Windows account creation, password changes, or system policy modifications are performed.
- Session expiry behavior must be explicitly configured and tested before enabling workstation lock/logoff actions.

## License

No license has been declared for this repository yet. Do not assume this project is licensed for redistribution until the repository owner adds the appropriate license.
