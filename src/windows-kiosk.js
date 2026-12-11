"use strict";

const fs = require("node:fs");
const path = require("node:path");
const { spawn } = require("node:child_process");

function findBrowser({ env = process.env, exists = fs.existsSync } = {}) {
  const candidates = [
    env.ORBIT_KIOSK_BROWSER_PATH,
    env.PROGRAMFILES && path.join(env.PROGRAMFILES, "Microsoft", "Edge", "Application", "msedge.exe"),
    env["PROGRAMFILES(X86)"] && path.join(env["PROGRAMFILES(X86)"], "Microsoft", "Edge", "Application", "msedge.exe"),
    env.LOCALAPPDATA && path.join(env.LOCALAPPDATA, "Microsoft", "Edge", "Application", "msedge.exe"),
    env.PROGRAMFILES && path.join(env.PROGRAMFILES, "Google", "Chrome", "Application", "chrome.exe"),
    env["PROGRAMFILES(X86)"] && path.join(env["PROGRAMFILES(X86)"], "Google", "Chrome", "Application", "chrome.exe")
  ].filter(Boolean);
  return candidates.find(exists) || null;
}

function launchKiosk({ url, browserPath, platform = process.platform, spawnImpl = spawn, exists = fs.existsSync }) {
  if (platform !== "win32") throw new Error("Kiosk browser launch is supported only on Windows.");
  if (!url || !url.startsWith("http://127.0.0.1:") && !url.startsWith("http://localhost:")) {
    throw new Error("Kiosk URL must point to the local ORBIT workstation screen.");
  }
  if (!browserPath || !exists(browserPath)) throw new Error("Microsoft Edge or Google Chrome was not found. Set ORBIT_KIOSK_BROWSER_PATH to a valid executable.");
  const args = ["--kiosk", url, "--no-first-run", "--disable-session-crashed-bubble"];
  if (/msedge\.exe$/i.test(browserPath)) args.push("--edge-kiosk-type=fullscreen");
  const child = spawnImpl(browserPath, args, { detached: false, stdio: "ignore", windowsHide: false });
  if (child && typeof child.on === "function") child.on("error", error => console.error("Could not launch the ORBIT kiosk browser:", error.message));
  return child;
}

module.exports = { findBrowser, launchKiosk };
