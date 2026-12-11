"use strict";

const http = require("node:http");

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[char]);
}

function createLocalUi({ host = "127.0.0.1", port = 4317, getStatus }) {
  if (!["127.0.0.1", "::1", "localhost"].includes(host)) {
    throw new Error("The local status UI must bind to loopback only");
  }
  const server = http.createServer((req, res) => {
    if (req.method !== "GET" || !["/", "/health"].includes(new URL(req.url, "http://localhost").pathname)) {
      res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
      return res.end("Not found");
    }
    const status = getStatus();
    if (new URL(req.url, "http://localhost").pathname === "/health") {
      res.writeHead(200, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
      return res.end(JSON.stringify({ ok: true, status: status.status, connected: status.connected }));
    }
    const color = status.connected ? "#16865b" : "#a36a16";
    res.writeHead(200, {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store",
      "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; frame-ancestors 'none'",
      "X-Content-Type-Options": "nosniff",
      "X-Frame-Options": "DENY"
    });
    res.end(`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>ORBIT Workstation</title><style>
      *{box-sizing:border-box}body{margin:0;min-height:100vh;display:grid;place-items:center;background:#0b1020;color:#edf2ff;font:16px system-ui}main{width:min(92vw,560px);padding:36px;border:1px solid #283451;border-radius:18px;background:#141d32}h1{margin:0;font-size:2rem;letter-spacing:.12em}p{color:#aab7d1}.state{display:inline-block;margin:22px 0 8px;padding:8px 14px;border-radius:999px;background:${color};color:white;font-weight:700;text-transform:uppercase}.row{display:flex;justify-content:space-between;border-top:1px solid #283451;padding:14px 0;color:#b9c5dc}small{color:#8493b1}
      </style><main><h1>ORBIT</h1><p>Managed workstation</p><div class="state">${escapeHtml(status.status)}</div><div class="row"><span>Server connection</span><strong>${status.connected ? "Connected" : "Not connected"}</strong></div><div class="row"><span>Device enrollment</span><strong>${status.enrolled ? "Enrolled" : "Required"}</strong></div><div class="row"><span>Last heartbeat</span><strong>${escapeHtml(status.lastHeartbeat || "Not yet received")}</strong></div><p>${escapeHtml(status.lastError || "This workstation is waiting for server instructions.")}</p><small>ORBIT Windows Client 0.1.0 · This screen does not grant access to a computer session.</small></main></html>`);
  });
  return {
    listen() {
      return new Promise((resolve, reject) => {
        server.once("error", reject);
        server.listen(port, host, () => {
          server.removeListener("error", reject);
          resolve(server.address());
        });
      });
    },
    close() {
      return new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
    }
  };
}

module.exports = { createLocalUi, escapeHtml };
