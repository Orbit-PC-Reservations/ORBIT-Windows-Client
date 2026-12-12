# ORBIT Windows Client

The official Windows workstation agent for ORBIT Server: https://github.com/Orbit-PC-Reservations/ORBIT-Server

ORBIT Windows Client connects managed Windows PCs to an ORBIT Server. It provides one-time device enrollment, workstation heartbeats, ORBIT user sign-in, reservation selection, and a server-authoritative session countdown.

> Deployment status: Functional workstation agent, but not a fully locked-down public kiosk. Do not deploy it on public/shared PCs until Windows Assigned Access is configured and the complete installation is tested on the target PCs.

## Requirements

- Windows 10 or Windows 11
- Node.js 22 LTS or newer
- An ORBIT Server with the Windows Client API enabled
- Microsoft Edge or Google Chrome for optional fullscreen kiosk display

## Run

~~~powershell
npm test
npm start
~~~

The local kiosk screen listens on http://127.0.0.1:4317 by default. Open the URL shown in the terminal.

For Windows, you can also double-click scripts\run-orbit-client.cmd.

## Optional fullscreen browser

Set ORBIT_KIOSK_MODE=true in .env to launch Microsoft Edge or Google Chrome in fullscreen kiosk mode when the client starts. The client auto-detects Edge first. Set ORBIT_KIOSK_BROWSER_PATH if auto-detection fails.

This only launches the browser fullscreen. It does not prevent Windows keyboard shortcuts, switching accounts, ending the process, or accessing the desktop. For a real public kiosk, configure Windows Assigned Access with Edge pointed at the local ORBIT URL, and run the ORBIT agent under the same dedicated kiosk Windows account.

## Install on a Windows workstation

From the extracted client repository, open PowerShell and run:

~~~powershell
Set-ExecutionPolicy -Scope Process Bypass
.\scripts\install-client.ps1
~~~

The installer copies the client to %LOCALAPPDATA%\ORBIT\WindowsClient, asks for the ORBIT Server URL on first setup, optionally enables fullscreen browser launch, registers a current-user logon task, and starts it. It requires Node.js 22.15 or newer and does not install a Windows service.

## Update or repair an existing installation

Download/extract the updated client repository and run scripts\install-client.ps1 again from the new folder. The installer stages the new files, stops the existing client task during replacement, preserves the existing .env configuration and DPAPI device identity, then restarts the task. It retains one previous program-folder copy as a rollback aid.

Run the installer while signed in as the same Windows user that owns the existing ORBIT installation. Windows DPAPI credentials cannot be moved to another Windows account or PC.

## Diagnose a workstation

Run:

~~~powershell
.\scripts\diagnose-client.ps1
~~~

The diagnostic checks Node.js, installed program files, the scheduled task, the local kiosk status endpoint, the configured server health endpoint, and recent client log entries. It does not print the saved device token or password. A failed check exits with code 1.

## Uninstall

To remove program files and the logon task while keeping the saved server URL, DPAPI device credentials, and logs:

~~~powershell
.\scripts\uninstall-client.ps1
~~~

To remove the client and all local ORBIT client data, including the saved device identity and logs:

~~~powershell
.\scripts\uninstall-client.ps1 -RemoveAllData
~~~

The full-data option requires typing a confirmation phrase. Re-enrollment will be required if the device credentials are removed.

## Start automatically at Windows sign-in

Run PowerShell as the Windows user that will operate the client:

~~~powershell
Set-ExecutionPolicy -Scope Process Bypass
.\scripts\install-autostart.ps1
~~~

This creates a Task Scheduler logon task for the current user. It is not a Windows service and does not run before that user signs in. The task runs as the same user so Windows DPAPI can decrypt the saved device credentials.

To remove it:

~~~powershell
.\scripts\uninstall-autostart.ps1
~~~

## Lock down a public workstation with Windows Assigned Access

The ORBIT client runs as a normal Windows user process. Fullscreen browser mode alone is not a security boundary. For a shared/public PC, configure Windows Assigned Access separately:

1. Create a dedicated standard (non-administrator) Windows account for the workstation.
2. Sign in to that Windows account once.
3. Install ORBIT while signed in as that account, and configure its server URL and device pairing. The scheduled task and DPAPI-protected device token must belong to this same Windows account.
4. Leave ORBIT_KIOSK_MODE=false when using Assigned Access; Windows will launch Edge itself.
5. In Windows Settings, open Accounts → Other users → Set up a kiosk (the exact labels vary by Windows version).
6. Choose Microsoft Edge as the kiosk app and configure it to open http://127.0.0.1:4317 in full-screen/digital-signage mode.
7. Assign the dedicated kiosk account, then restart and test the workstation before making it available to users.

The ORBIT logon task starts the local agent under the kiosk account. Edge displays the local sign-in screen; ORBIT validates user credentials and reservations with the server. Keep the kiosk Windows account separate from administrator accounts.

If the Windows edition does not offer Assigned Access, fullscreen launch is only a convenience and does not prevent users from leaving the browser. Do not treat that configuration as a secure public workstation.

## Configuration

Copy .env.example to .env if you need to override defaults.

| Variable | Default | Purpose |
| --- | --- | --- |
| ORBIT_SERVER_URL | http://127.0.0.1:3000 | ORBIT Server base URL |
| ORBIT_DEVICE_ID | unset | Optional development override |
| ORBIT_DEVICE_TOKEN | unset | Optional development-only token override |
| ORBIT_CREDENTIAL_FILE | %LOCALAPPDATA%\ORBIT\device-credentials.dpapi | Windows DPAPI-protected device credentials |
| ORBIT_LOG_FILE | %LOCALAPPDATA%\ORBIT\logs\client.log | Rotating workstation log file |
| ORBIT_CLIENT_HOST | 127.0.0.1 | Local UI bind address (loopback only) |
| ORBIT_CLIENT_PORT | 4317 | Local UI port |
| ORBIT_HEARTBEAT_INTERVAL_MS | 30000 | Heartbeat interval |
| ORBIT_SESSION_POLL_INTERVAL_MS | 5000 | Active-session status poll interval |
| ORBIT_REQUEST_TIMEOUT_MS | 10000 | API request timeout |
| ORBIT_KIOSK_MODE | false | Launch the fullscreen browser |
| ORBIT_KIOSK_BROWSER_PATH | auto-detect | Optional browser executable path |

Do not commit .env or share device tokens. On Windows, enrolled device credentials are encrypted with DPAPI for the Windows user running the client. Moving the encrypted file to another Windows user or PC will not make it usable.

## First-time workstation setup

1. In the ORBIT Server dashboard, add a computer and add a user.
2. Open the user row's Set password action and set an ORBIT password of at least 12 characters.
3. Create a reservation for that user and assign it to the workstation.
4. In the computer row, choose Pair device and copy the one-time code (valid for 10 minutes).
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
- Optional fullscreen Edge/Chrome launch and current-user logon task.
- Install/repair, safe uninstall, and workstation diagnostic scripts.
- Automated tests and CI on Windows and Ubuntu.

## Security and limitations

- Device tokens are sent only in the Authorization header.
- The local UI binds to loopback and exposes no remote administration endpoint.
- Server session expiry is authoritative; when the server reports no active session, the kiosk UI returns to sign-in.
- This version does not lock Windows, log off a Windows account, or independently prevent users from switching away from the local UI. Configure Windows Assigned Access for a real kiosk boundary.
- Remote ORBIT Server access must use HTTPS. The server refuses non-loopback binding unless TLS is configured.
- No Windows user accounts are created or modified.

## Matching server API

The server-side implementation is developed in ORBIT-Server: https://github.com/Orbit-PC-Reservations/ORBIT-Server. It provides device enrollment, heartbeats, user authentication, assigned-reservation lookup, and session lifecycle endpoints.

## License

No license has been declared for this repository yet. Do not assume this project is licensed for redistribution until the repository owner adds the appropriate license.
