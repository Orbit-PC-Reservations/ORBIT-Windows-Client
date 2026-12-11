"use strict";

const fs = require("node:fs");
const { spawn } = require("node:child_process");

function runPowerShell(script, payload) {
  return new Promise((resolve, reject) => {
    const child = spawn("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", script], {
      windowsHide: true,
      stdio: ["pipe", "pipe", "pipe"]
    });
    let stdout = "", stderr = "";
    child.stdout.setEncoding("utf8").on("data", chunk => { stdout += chunk; });
    child.stderr.setEncoding("utf8").on("data", chunk => { stderr += chunk; });
    child.once("error", reject);
    child.once("close", code => {
      if (code !== 0) return reject(new Error(stderr.trim() || "Windows credential protection failed."));
      resolve(stdout.trim());
    });
    child.stdin.end(JSON.stringify(payload));
  });
}

async function saveCredentials({ filePath, credentials, platform = process.platform, runner = runPowerShell }) {
  if (platform !== "win32") throw new Error("Secure device credential storage is available only on Windows.");
  if (!filePath || !credentials || !credentials.deviceId || !credentials.deviceToken) {
    throw new Error("A credential file path, device ID, and device token are required.");
  }
  const secret = JSON.stringify({ deviceId: String(credentials.deviceId), deviceToken: String(credentials.deviceToken) });
  const script = "$ErrorActionPreference='Stop'; $payload=ConvertFrom-Json ([Console]::In.ReadToEnd()); $parent=Split-Path -Parent $payload.path; New-Item -ItemType Directory -Force -Path $parent | Out-Null; $secure=ConvertTo-SecureString -String $payload.secret -AsPlainText -Force; $cipher=ConvertFrom-SecureString $secure; [System.IO.File]::WriteAllText($payload.path,$cipher)";
  await runner(script, { path: filePath, secret });
}

async function loadCredentials({ filePath, platform = process.platform, exists = fs.existsSync, runner = runPowerShell }) {
  if (platform !== "win32") return null;
  if (!filePath || !exists(filePath)) return null;
  const script = "$ErrorActionPreference='Stop'; $payload=ConvertFrom-Json ([Console]::In.ReadToEnd()); $cipher=[System.IO.File]::ReadAllText($payload.path); $secure=ConvertTo-SecureString $cipher; $ptr=[Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure); try { [Console]::Out.Write([Runtime.InteropServices.Marshal]::PtrToStringBSTR($ptr)) } finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ptr) }";
  const raw = await runner(script, { path: filePath });
  let credentials;
  try { credentials = JSON.parse(raw); }
  catch { throw new Error("The saved ORBIT device credentials could not be read."); }
  if (!credentials.deviceId || !credentials.deviceToken) throw new Error("The saved ORBIT device credentials are incomplete.");
  return credentials;
}

module.exports = { loadCredentials, saveCredentials, runPowerShell };
