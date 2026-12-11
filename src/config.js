"use strict";

const fs = require("node:fs");
const path = require("node:path");

function parseEnvFile(filePath) {
  if (!fs.existsSync(filePath)) return {};
  const values = {};
  for (const raw of fs.readFileSync(filePath, "utf8").split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const index = line.indexOf("=");
    if (index < 1) continue;
    const key = line.slice(0, index).trim();
    let value = line.slice(index + 1).trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    values[key] = value;
  }
  return values;
}

function positiveInteger(value, fallback, name, min = 1, max = 3600000) {
  if (value === undefined || value === "") return fallback;
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed < min || parsed > max) {
    throw new Error(name + " must be an integer between " + min + " and " + max);
  }
  return parsed;
}

function booleanValue(value, fallback, name) {
  if (value === undefined || value === "") return fallback;
  if (["true", "1", "yes"].includes(String(value).toLowerCase())) return true;
  if (["false", "0", "no"].includes(String(value).toLowerCase())) return false;
  throw new Error(name + " must be true or false");
}

function loadConfig(env = process.env, cwd = process.cwd()) {
  const file = parseEnvFile(path.join(cwd, ".env"));
  const read = (key, fallback = "") => env[key] !== undefined ? env[key] : (file[key] !== undefined ? file[key] : fallback);
  const serverUrl = new URL(read("ORBIT_SERVER_URL", "http://127.0.0.1:3000"));
  if (!["http:", "https:"].includes(serverUrl.protocol)) throw new Error("ORBIT_SERVER_URL must use HTTP or HTTPS");
  const localServer = ["localhost", "127.0.0.1", "::1"].includes(serverUrl.hostname);
  if (serverUrl.protocol !== "https:" && !localServer) {
    throw new Error("HTTPS is required when ORBIT_SERVER_URL is not a loopback address");
  }
  if (serverUrl.username || serverUrl.password) throw new Error("Do not put credentials in ORBIT_SERVER_URL");
  return Object.freeze({
    serverUrl: serverUrl.origin,
    deviceId: read("ORBIT_DEVICE_ID"),
    deviceToken: read("ORBIT_DEVICE_TOKEN"),
    credentialFile: read("ORBIT_CREDENTIAL_FILE") || path.join(read("LOCALAPPDATA", cwd), "ORBIT", "device-credentials.dpapi"),
    logFile: read("ORBIT_LOG_FILE") || path.join(read("LOCALAPPDATA", cwd), "ORBIT", "logs", "client.log"),
    host: read("ORBIT_CLIENT_HOST", "127.0.0.1"),
    port: positiveInteger(read("ORBIT_CLIENT_PORT"), 4317, "ORBIT_CLIENT_PORT", 1, 65535),
    heartbeatIntervalMs: positiveInteger(read("ORBIT_HEARTBEAT_INTERVAL_MS"), 30000, "ORBIT_HEARTBEAT_INTERVAL_MS", 5000),
    sessionPollIntervalMs: positiveInteger(read("ORBIT_SESSION_POLL_INTERVAL_MS"), 5000, "ORBIT_SESSION_POLL_INTERVAL_MS", 1000, 60000),
    requestTimeoutMs: positiveInteger(read("ORBIT_REQUEST_TIMEOUT_MS"), 10000, "ORBIT_REQUEST_TIMEOUT_MS", 500, 120000),
    kioskMode: booleanValue(read("ORBIT_KIOSK_MODE"), false, "ORBIT_KIOSK_MODE"),
    kioskBrowserPath: read("ORBIT_KIOSK_BROWSER_PATH")
  });
}

module.exports = { loadConfig, parseEnvFile };
