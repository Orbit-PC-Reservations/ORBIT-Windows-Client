"use strict";

const { loadConfig } = require("./config");
const { OrbitApi } = require("./api");
const { WorkstationAgent } = require("./agent");
const { createLocalUi } = require("./local-ui");
const { loadCredentials, saveCredentials } = require("./credential-store");
const { findBrowser, launchKiosk } = require("./windows-kiosk");
const { createLogger } = require("./logger");

async function main() {
  const config = loadConfig();
  const logger = createLogger({ filePath: config.logFile });
  try {
    const stored = await loadCredentials({ filePath: config.credentialFile });
    const api = new OrbitApi({
      baseUrl: config.serverUrl,
      deviceId: config.deviceId || (stored && stored.deviceId) || "",
      token: config.deviceToken || (stored && stored.deviceToken) || "",
      timeoutMs: config.requestTimeoutMs
    });
    let previousStatus = null;
    const agent = new WorkstationAgent({
      api,
      intervalMs: config.heartbeatIntervalMs,
      sessionPollIntervalMs: config.sessionPollIntervalMs,
      onChange: state => {
        if (state.status !== previousStatus) {
          logger.info("Workstation state changed", state.status);
          previousStatus = state.status;
        }
      }
    });
    const ui = createLocalUi({
      host: config.host,
      port: config.port,
      getStatus: () => agent.snapshot(),
      api,
      refreshSession: () => agent.refreshSession(),
      saveCredentials: credentials => saveCredentials({ filePath: config.credentialFile, credentials }),
      onEnrolled: () => agent.markEnrolled()
    });
    const address = await ui.listen();
    agent.start();
    const localUrl = "http://127.0.0.1:" + address.port;
    if (config.kioskMode) {
      launchKiosk({ url: localUrl, browserPath: config.kioskBrowserPath || findBrowser() });
    }
    logger.info("ORBIT Windows Client started", localUrl);
    logger.info("Device enrollment state", api.deviceId && api.token ? "enrolled" : "awaiting enrollment");
    if (config.kioskMode) logger.info("Fullscreen kiosk browser launch enabled.");
    const shutdown = () => {
      logger.info("ORBIT Windows Client shutting down.");
      agent.stop();
      ui.close().finally(() => process.exit(0));
    };
    process.once("SIGINT", shutdown);
    process.once("SIGTERM", shutdown);
  } catch (error) {
    logger.error("ORBIT Windows Client startup failed", error.message);
    throw error;
  }
}

if (require.main === module) {
  main().catch((error) => {
    console.error("ORBIT client failed to start:", error.message);
    process.exitCode = 1;
  });
}

module.exports = { main };
