"use strict";

const { loadConfig } = require("./config");
const { OrbitApi } = require("./api");
const { WorkstationAgent } = require("./agent");
const { createLocalUi } = require("./local-ui");\nconst { loadCredentials, saveCredentials } = require("./credential-store");

async function main() {
  const config = loadConfig();
  const api = new OrbitApi({
    baseUrl: config.serverUrl,
    deviceId: config.deviceId,
    token: config.deviceToken,
    timeoutMs: config.requestTimeoutMs
  });
  const agent = new WorkstationAgent({ api, intervalMs: config.heartbeatIntervalMs });
  const ui = createLocalUi({ host: config.host, port: config.port, getStatus: () => agent.snapshot(), api, refreshSession: () => agent.refreshSession(), saveCredentials: credentials => saveCredentials({ filePath: config.credentialFile, credentials }), onEnrolled: () => agent.markEnrolled() });
  const address = await ui.listen();
  agent.start();
  console.log("ORBIT local status page: http://" + address.address + ":" + address.port);
  console.log("Workstation state: " + (config.deviceId && config.deviceToken ? "enrolled" : "awaiting enrollment"));
  const shutdown = () => {
    agent.stop();
    ui.close().finally(() => process.exit(0));
  };
  process.once("SIGINT", shutdown);
  process.once("SIGTERM", shutdown);
}

if (require.main === module) {
  main().catch((error) => {
    console.error("ORBIT client failed to start:", error.message);
    process.exitCode = 1;
  });
}

module.exports = { main };
