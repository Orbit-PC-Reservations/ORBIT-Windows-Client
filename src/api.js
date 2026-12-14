"use strict";

class OrbitApi {
  constructor({ baseUrl, deviceId, token, timeoutMs = 10000, fetchImpl = fetch }) {
    this.baseUrl = new URL(baseUrl);
    this.deviceId = deviceId;
    this.token = token;
    this.userToken = null;
    this.timeoutMs = timeoutMs;
    this.fetch = fetchImpl;
  }

  async request(route, { method = "GET", body } = {}) {
    if (!route.startsWith("/") || route.startsWith("//")) throw new Error("API route must be an absolute path");
    if (!this.deviceId || !this.token) throw new Error("This workstation has not been enrolled");
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), this.timeoutMs);
    try {
      const response = await this.fetch(new URL(route, this.baseUrl), {
        method,
        headers: {
          "Accept": "application/json",
          "Authorization": "Bearer " + this.token,
          "X-ORBIT-Device": this.deviceId,
          ...(this.userToken ? { "X-ORBIT-User-Session": this.userToken } : {}),
          ...(body === undefined ? {} : { "Content-Type": "application/json" })
        },
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: controller.signal
      });
      const text = await response.text();
      let data = null;
      if (text) {
        try { data = JSON.parse(text); }
        catch { throw new Error("ORBIT Server returned an invalid response"); }
      }
      if (!response.ok) {
        const message = data && typeof data.error === "string" ? data.error : "ORBIT Server request failed (" + response.status + ")";
        const error = new Error(message);
        error.status = response.status;
        throw error;
      }
      return data;
    } catch (error) {
      if (error.name === "AbortError") throw new Error("ORBIT Server request timed out");
      throw error;
    } finally {
      clearTimeout(timeout);
    }
  }

  async checkHealth() {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), this.timeoutMs);
    try {
      const response = await this.fetch(new URL("/health", this.baseUrl), { headers: { "Accept": "application/json" }, signal: controller.signal });
      if (!response.ok) throw new Error("ORBIT Server health check failed (" + response.status + ")");
      const data = await response.json();
      if (!data || data.status !== "ok") throw new Error("ORBIT Server health check returned an invalid response");
      return data;
    } catch (error) {
      if (error.name === "AbortError") throw new Error("ORBIT Server health check timed out");
      throw error;
    } finally { clearTimeout(timeout); }
  }

  async enroll(code) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), this.timeoutMs);
    try {
      const response = await this.fetch(new URL("/api/device/enroll", this.baseUrl), {
        method: "POST",
        headers: { "Accept": "application/json", "Content-Type": "application/json" },
        body: JSON.stringify({ code }),
        signal: controller.signal
      });
      const text = await response.text();
      let data = null;
      if (text) {
        try { data = JSON.parse(text); }
        catch { throw new Error("ORBIT Server returned an invalid response"); }
      }
      if (!response.ok) {
        const error = new Error(data && data.error ? data.error : "Device enrollment failed (" + response.status + ")");
        error.status = response.status;
        throw error;
      }
      if (!data || !data.deviceId || !data.deviceToken) throw new Error("ORBIT Server returned incomplete device credentials");
      this.deviceId = String(data.deviceId);
      this.token = data.deviceToken;
      return data;
    } catch (error) {
      if (error.name === "AbortError") throw new Error("ORBIT Server request timed out");
      throw error;
    } finally {
      clearTimeout(timeout);
    }
  }

  heartbeat(details = {}) {
    return this.request("/api/device/heartbeat", { method: "POST", body: details });
  }

  getSession() {
    return this.request("/api/device/session");
  }

  getReservations() {
    return this.request("/api/device/user/reservations");
  }

  async login(username, password) {
    const result = await this.request("/api/device/user/login", { method: "POST", body: { username, password } });
    this.userToken = result.userToken;
    return result;
  }

  clearUserSession() {
    this.userToken = null;
  }

  startSession(reservationId) {
    return this.request("/api/device/session/start", { method: "POST", body: { reservationId } });
  }

  endSession(reason = "user-ended") {
    return this.request("/api/device/session/end", { method: "POST", body: { reason } });
  }
}

module.exports = { OrbitApi };
