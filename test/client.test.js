"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { loadConfig, parseEnvFile } = require("../src/config");
const { OrbitApi } = require("../src/api");
const { WorkstationAgent } = require("../src/agent");
const { escapeHtml, createLocalUi } = require("../src/local-ui");

test("loads safe loopback defaults", () => {
  const config = loadConfig({}, "/directory-that-does-not-exist");
  assert.equal(config.serverUrl, "http://127.0.0.1:3000");
  assert.equal(config.host, "127.0.0.1");
  assert.equal(config.port, 4317);
  assert.equal(config.deviceToken, "");
});

test("requires HTTPS for non-loopback servers", () => {
  assert.throws(() => loadConfig({ ORBIT_SERVER_URL: "http://192.168.1.20:3000" }), /HTTPS is required/);
  assert.equal(loadConfig({ ORBIT_SERVER_URL: "https://orbit.example.com" }).serverUrl, "https://orbit.example.com");
});

test("rejects invalid ports and heartbeat intervals", () => {
  assert.throws(() => loadConfig({ ORBIT_CLIENT_PORT: "70000" }), /ORBIT_CLIENT_PORT/);
  assert.throws(() => loadConfig({ ORBIT_HEARTBEAT_INTERVAL_MS: "100" }), /ORBIT_HEARTBEAT_INTERVAL_MS/);
});

test("parses dotenv values and ignores comments", () => {
  const fs = require("node:fs");
  const os = require("node:os");
  const path = require("node:path");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "orbit-config-"));
  const file = path.join(dir, ".env");
  fs.writeFileSync(file, "# comment\nORBIT_DEVICE_ID=pc-01\nORBIT_DEVICE_TOKEN=\"token value\"\n");
  try {
    assert.deepEqual(parseEnvFile(file), { ORBIT_DEVICE_ID: "pc-01", ORBIT_DEVICE_TOKEN: "token value" });
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("API requires enrollment and sends bearer auth", async () => {
  const apiUnpaired = new OrbitApi({ baseUrl: "http://127.0.0.1:3000", deviceId: "", token: "" });
  await assert.rejects(apiUnpaired.heartbeat(), /not been enrolled/);
  let request;
  const api = new OrbitApi({
    baseUrl: "http://127.0.0.1:3000",
    deviceId: "pc-01",
    token: "secret",
    fetchImpl: async (url, options) => {
      request = { url: String(url), options };
      return { ok: true, status: 200, text: async () => '{"status":"online"}' };
    }
  });
  const result = await api.heartbeat({ clientVersion: "test" });
  assert.equal(result.status, "online");
  assert.equal(request.options.headers.Authorization, "Bearer secret");
  assert.equal(request.options.headers["X-ORBIT-Device"], "pc-01");
  assert.equal(request.url, "http://127.0.0.1:3000/api/device/heartbeat");
});

test("login stores a short-lived user token for session calls", async () => {
  const seen = [];
  const api = new OrbitApi({
    baseUrl: "http://127.0.0.1:3000",
    deviceId: "pc-01",
    token: "device-secret",
    fetchImpl: async (url, options) => {
      seen.push(options.headers);
      if (String(url).endsWith("/api/device/user/login")) {
        return { ok: true, status: 200, text: async () => '{"userToken":"user-session-token","user":{"id":1}}' };
      }
      return { ok: true, status: 200, text: async () => '{"sessionId":2}' };
    }
  });
  await api.login("student", "password");
  await api.startSession(12);
  assert.equal(seen[1]["X-ORBIT-User-Session"], "user-session-token");
  api.clearUserSession();
  await api.endSession();
  assert.equal(seen[2]["X-ORBIT-User-Session"], undefined);
});

test("public enrollment accepts a one-time pairing code without device credentials", async () => {
  let request;
  const api = new OrbitApi({
    baseUrl: "https://orbit.example.test",
    fetchImpl: async (url, options) => {
      request = { url: String(url), options };
      return { ok: true, status: 201, text: async () => '{"deviceId":7,"deviceToken":"new-secret","computerName":"LAB-PC-07"}' };
    }
  });
  const result = await api.enroll("PAIR-CODE");
  assert.equal(result.deviceId, 7);
  assert.equal(api.deviceId, "7");
  assert.equal(api.token, "new-secret");
  assert.equal(request.options.headers.Authorization, undefined);
  assert.equal(JSON.parse(request.options.body).code, "PAIR-CODE");
});

test("API reports server errors and invalid JSON", async () => {
  const makeApi = (fetchImpl) => new OrbitApi({ baseUrl: "http://127.0.0.1:3000", deviceId: "pc", token: "x", fetchImpl });
  await assert.rejects(makeApi(async () => ({ ok: false, status: 401, text: async () => '{"error":"Unauthorized"}' })).heartbeat(), /Unauthorized/);
  await assert.rejects(makeApi(async () => ({ ok: true, status: 200, text: async () => 'not-json' })).heartbeat(), /invalid response/);
});

test("agent reports unpaired state without making a network call", async () => {
  let calls = 0;
  const agent = new WorkstationAgent({ api: { deviceId: "", token: "", heartbeat: async () => { calls++; } } });
  agent.running = true;
  await agent.heartbeat();
  assert.equal(agent.snapshot().status, "unpaired");
  assert.equal(calls, 0);
  agent.stop();
});

test("agent reports heartbeat success and failure", async () => {
  const api = { deviceId: "pc", token: "x", heartbeat: async () => ({ status: "online" }), getSession: async () => ({ session: null }) };
  const agent = new WorkstationAgent({ api, clock: () => new Date("2026-01-01T00:00:00.000Z") });
  agent.running = true;
  await agent.heartbeat();
  assert.equal(agent.snapshot().connected, true);
  assert.equal(agent.snapshot().status, "online");
  api.heartbeat = async () => { throw new Error("network down"); };
  await agent.heartbeat();
  assert.equal(agent.snapshot().connected, false);
  assert.equal(agent.snapshot().lastError, "network down");
  agent.stop();
});

test("local kiosk UI serves enrollment and status and handles enrollment", async () => {
  const { createLocalUi } = require("../src/local-ui");
  let enrolled = false, saved = null, marked = false;
  const api = {
    enroll: async code => { assert.equal(code, "ONE-TIME"); enrolled = true; return { deviceId: 3, deviceToken: "secret", computerName: "LAB-03" }; },
    login: async () => ({ user: { id: 1, username: "student" }, userToken: "user-token" }),
    getReservations: async () => [],
    startSession: async () => ({ sessionId: 4 }),
    endSession: async () => ({ ok: true }),
    clearUserSession() {}
  };
  const ui = createLocalUi({
    port: 0,
    getStatus: () => ({ status: enrolled ? "connecting" : "unpaired", enrolled, connected: false }),
    api,
    saveCredentials: async credentials => { saved = credentials; },
    onEnrolled: () => { marked = true; }
  });
  const address = await ui.listen();
  const base = "http://127.0.0.1:" + address.port;
  try {
    const page = await fetch(base + "/");
    assert.equal(page.status, 200);
    assert.match(await page.text(), /Connect this PC/);
    const status = await fetch(base + "/status");
    assert.equal((await status.json()).enrolled, false);
    const response = await fetch(base + "/enroll", {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ code: "ONE-TIME" })
    });
    assert.equal(response.status, 200);
    assert.deepEqual(saved, { deviceId: 3, deviceToken: "secret" });
    assert.equal(marked, true);
  } finally {
    await ui.close();
  }
});

test("credential store uses a Windows DPAPI runner and rejects other platforms", async () => {
  const { saveCredentials, loadCredentials } = require("../src/credential-store");
  let savedPayload;
  await saveCredentials({
    filePath: "C:\\Users\\Test\\AppData\\Local\\ORBIT\\device.dpapi",
    credentials: { deviceId: 9, deviceToken: "device-secret" },
    platform: "win32",
    runner: async (script, payload) => { savedPayload = payload; return ""; }
  });
  assert.equal(JSON.parse(savedPayload.secret).deviceId, "9");
  await assert.rejects(saveCredentials({
    filePath: "/tmp/device.dpapi",
    credentials: { deviceId: 1, deviceToken: "x" },
    platform: "linux"
  }), /only on Windows/);
  const loaded = await loadCredentials({
    filePath: "C:\\Users\\Test\\AppData\\Local\\ORBIT\\device.dpapi",
    platform: "win32",
    exists: () => true,
    runner: async () => '{"deviceId":"9","deviceToken":"device-secret"}'
  });
  assert.deepEqual(loaded, { deviceId: "9", deviceToken: "device-secret" });
});

test("session polling interval is validated and configurable", () => {
  assert.equal(loadConfig({ ORBIT_SESSION_POLL_INTERVAL_MS: "1000" }).sessionPollIntervalMs, 1000);
  assert.throws(() => loadConfig({ ORBIT_SESSION_POLL_INTERVAL_MS: "500" }), /ORBIT_SESSION_POLL_INTERVAL_MS/);
});

test("kiosk mode configuration is opt-in and validates booleans", () => {
  assert.equal(loadConfig({ ORBIT_KIOSK_MODE: "true" }).kioskMode, true);
  assert.equal(loadConfig({ ORBIT_KIOSK_MODE: "false" }).kioskMode, false);
  assert.throws(() => loadConfig({ ORBIT_KIOSK_MODE: "sometimes" }), /ORBIT_KIOSK_MODE/);
});

test("Windows kiosk launcher validates platform and starts Edge in fullscreen", () => {
  const { launchKiosk, findBrowser } = require("../src/windows-kiosk");
  assert.throws(() => launchKiosk({ url: "http://127.0.0.1:4317", browserPath: "msedge.exe", platform: "linux" }), /only on Windows/);
  let launched;
  const child = {};
  const result = launchKiosk({
    url: "http://127.0.0.1:4317",
    browserPath: "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
    platform: "win32",
    exists: () => true,
    spawnImpl: (...args) => { launched = args; return child; }
  });
  assert.equal(result, child);
  assert.equal(launched[0], "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe");
  assert.ok(launched[1].includes("--kiosk"));
  assert.ok(launched[1].includes("--edge-kiosk-type=fullscreen"));
  assert.equal(findBrowser({ env: { ORBIT_KIOSK_BROWSER_PATH: "C:\\Edge\\msedge.exe" }, exists: () => true }), "C:\\Edge\\msedge.exe");
  assert.throws(() => launchKiosk({ url: "https://example.com", browserPath: "msedge.exe", platform: "win32" }), /local ORBIT/);
});

test("agent clears active session when device credentials are revoked", async () => {
  const error = new Error("Device revoked");
  error.status = 401;
  const api = { deviceId: "pc", token: "old-token", heartbeat: async () => { throw error; }, getSession: async () => ({ session: null }) };
  const agent = new WorkstationAgent({ api });
  agent.state.session = { id: 5, expires_at: "2026-12-11T23:00:00.000Z" };
  agent.running = true;
  await agent.heartbeat();
  assert.equal(agent.snapshot().enrolled, false);
  assert.equal(agent.snapshot().session, null);
  assert.equal(agent.snapshot().status, "unpaired");
  agent.stop();
});

test("agent session refresh clears access after server authorization failure", async () => {
  const error = new Error("Device revoked");
  error.status = 403;
  const api = { deviceId: "pc", token: "old-token", getSession: async () => { throw error; } };
  const agent = new WorkstationAgent({ api });
  agent.state.session = { id: 8 };
  await assert.rejects(agent.refreshSession(), /Device revoked/);
  assert.equal(agent.snapshot().enrolled, false);
  assert.equal(agent.snapshot().session, null);
  assert.equal(agent.snapshot().connected, false);
});

test("agent starts and stops both heartbeat and session polling timers", () => {
  const api = { deviceId: "pc", token: "x", heartbeat: async () => ({ status: "online" }), getSession: async () => ({ session: null }) };
  const agent = new WorkstationAgent({ api, intervalMs: 60000, sessionPollIntervalMs: 60000 });
  agent.start();
  assert.ok(agent.timer);
  assert.ok(agent.sessionTimer);
  agent.stop();
  assert.equal(agent.timer, null);
  assert.equal(agent.sessionTimer, null);
});

test("logger writes timestamped entries and rotates its previous file", () => {
  const fs = require("node:fs");
  const os = require("node:os");
  const path = require("node:path");
  const { createLogger } = require("../src/logger");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "orbit-logs-"));
  const file = path.join(dir, "client.log");
  const quietConsole = { log() {}, warn() {}, error() {} };
  try {
    const logger = createLogger({ filePath: file, maxBytes: 100, consoleImpl: quietConsole });
    logger.info("client started", "http://127.0.0.1:4317");
    logger.warn("network unavailable");
    const first = fs.readFileSync(file, "utf8");
    assert.match(first, /\\[INFO\\] client started/);
    assert.match(first, /\\[WARN\\] network unavailable/);
    logger.error("simulated error");
    assert.ok(fs.existsSync(file + ".1"));
    assert.match(fs.readFileSync(file, "utf8"), /simulated error/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("HTML output escapes untrusted status text", () => {
  assert.equal(escapeHtml('<script "x">&'), '&lt;script &quot;x&quot;&gt;&amp;');
  assert.throws(() => createLocalUi({ host: "0.0.0.0", getStatus: () => ({}) }), /loopback only/);
});
