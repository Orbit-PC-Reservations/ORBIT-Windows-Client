"use strict";

const fs = require("node:fs");
const path = require("node:path");

function createLogger({ filePath, maxBytes = 2 * 1024 * 1024, consoleImpl = console } = {}) {
  function rotateIfNeeded() {
    if (!filePath || !fs.existsSync(filePath)) return;
    try {
      if (fs.statSync(filePath).size < maxBytes) return;
      const previous = filePath + ".1";
      if (fs.existsSync(previous)) fs.unlinkSync(previous);
      fs.renameSync(filePath, previous);
    } catch (error) {
      consoleImpl.error("ORBIT log rotation failed:", error.message);
    }
  }

  function write(level, message, detail) {
    const line = new Date().toISOString() + " [" + level.toUpperCase() + "] " +
      String(message) + (detail ? " " + String(detail) : "") + "\n";
    if (filePath) {
      try {
        fs.mkdirSync(path.dirname(filePath), { recursive: true });
        rotateIfNeeded();
        fs.appendFileSync(filePath, line, { encoding: "utf8", mode: 0o600 });
      } catch (error) {
        consoleImpl.error("ORBIT could not write its log file:", error.message);
      }
    }
    const method = level === "error" ? "error" : level === "warn" ? "warn" : "log";
    if (consoleImpl && typeof consoleImpl[method] === "function") consoleImpl[method](line.trimEnd());
  }

  return Object.freeze({
    info: (message, detail) => write("info", message, detail),
    warn: (message, detail) => write("warn", message, detail),
    error: (message, detail) => write("error", message, detail)
  });
}

module.exports = { createLogger };
