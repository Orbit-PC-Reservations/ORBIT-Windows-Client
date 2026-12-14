"use strict";

class WorkstationAgent {
  constructor({ api, intervalMs = 30000, sessionPollIntervalMs = 5000, onChange = () => {}, clock = () => new Date() }) {
    this.api = api;
    this.intervalMs = intervalMs;
    this.sessionPollIntervalMs = sessionPollIntervalMs;
    this.onChange = onChange;
    this.clock = clock;
    this.timer = null;
    this.sessionTimer = null;
    this.running = false;
    this.inFlight = false;
    this.sessionInFlight = false;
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
      try {
        await this.api.checkHealth();
        this.update({ status: "unpaired", connected: true, lastError: "This PC needs to be enrolled by an administrator." });
      } catch (error) {
        this.update({ status: "unpaired", connected: false, lastError: error.message });
      }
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
      if (error.status === 401 || error.status === 403) {
        this.update({ status: "unpaired", enrolled: false, connected: false, session: null, lastError: error.message });
      } else {
        this.update({ status: "offline", connected: false, lastError: error.message });
      }
    } finally {
      this.inFlight = false;
    }
  }

  markEnrolled() {
    this.update({ enrolled: true, status: "connecting", lastError: null });
    if (this.running) void this.heartbeat();
  }

  async refreshSession() {
    if (this.sessionInFlight) return { session: this.state.session };
    if (!this.state.enrolled) return { session: null };
    this.sessionInFlight = true;
    try {
      const current = await this.api.getSession();
      this.update({ session: current.session || null, lastError: null });
      return current;
    } catch (error) {
      if (error.status === 401 || error.status === 403) {
        this.update({ status: "unpaired", enrolled: false, connected: false, session: null, lastError: error.message });
      }
      throw error;
    } finally {
      this.sessionInFlight = false;
    }
  }

  start() {
    if (this.running) return;
    this.running = true;
    void this.heartbeat();
    this.timer = setInterval(() => void this.heartbeat(), this.intervalMs);
    this.sessionTimer = setInterval(() => {
      if (this.running && this.state.enrolled) {
        void this.refreshSession().catch(error => {
          if (error.status !== 401 && error.status !== 403) this.update({ lastError: error.message });
        });
      }
    }, this.sessionPollIntervalMs);
    if (this.timer.unref) this.timer.unref();
    if (this.sessionTimer.unref) this.sessionTimer.unref();
  }

  stop() {
    this.running = false;
    if (this.timer) clearInterval(this.timer);
    if (this.sessionTimer) clearInterval(this.sessionTimer);
    this.timer = null;
    this.sessionTimer = null;
  }
}

module.exports = { WorkstationAgent };
