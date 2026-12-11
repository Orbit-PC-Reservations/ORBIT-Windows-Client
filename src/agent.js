"use strict";

class WorkstationAgent {
  constructor({ api, intervalMs = 30000, onChange = () => {}, clock = () => new Date() }) {
    this.api = api;
    this.intervalMs = intervalMs;
    this.onChange = onChange;
    this.clock = clock;
    this.timer = null;
    this.running = false;
    this.inFlight = false;
    this.state = {
      status: "starting",
      enrolled: Boolean(api.deviceId && api.token),
      connected: false,
      lastHeartbeat: null,
      lastError: null,
      session: null
    };
  }

  snapshot() {
    return { ...this.state, session: this.state.session ? { ...this.state.session } : null };
  }

  update(patch) {
    this.state = { ...this.state, ...patch };
    this.onChange(this.snapshot());
  }

  async heartbeat() {
    if (this.inFlight || !this.running) return;
    if (!this.state.enrolled) {
      this.update({ status: "unpaired", connected: false, lastError: "This PC needs to be enrolled by an administrator." });
      return;
    }
    this.inFlight = true;
    try {
      const result = await this.api.heartbeat({ clientVersion: "0.1.0", reportedAt: this.clock().toISOString() });
      const current = await this.api.getSession();
      this.update({
        status: result && result.status === "maintenance" ? "maintenance" : "online",
        connected: true,
        lastHeartbeat: this.clock().toISOString(),
        lastError: null,
        session: current.session || null
      });
    } catch (error) {
      this.update({ status: "offline", connected: false, lastError: error.message });
    } finally {
      this.inFlight = false;
    }
  }

  markEnrolled() {\n    this.update({ enrolled: true, status: "connecting", lastError: null });\n    if (this.running) void this.heartbeat();\n  }\n\n  async refreshSession() {
    const current = await this.api.getSession();
    this.update({ session: current.session || null });
    return current;
  }

  start() {
    if (this.running) return;
    this.running = true;
    void this.heartbeat();
    this.timer = setInterval(() => void this.heartbeat(), this.intervalMs);
    if (this.timer.unref) this.timer.unref();
  }

  stop() {
    this.running = false;
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }
}

module.exports = { WorkstationAgent };
