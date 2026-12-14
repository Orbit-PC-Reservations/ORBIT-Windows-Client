"use strict";

const http = require("node:http");

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[char]);
}

function sendJson(res, status, data) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff"
  });
  res.end(body);
}

function readJson(req) {
  return new Promise((resolve, reject) => {
    let raw = "";
    req.setEncoding("utf8");
    req.on("data", chunk => {
      raw += chunk;
      if (Buffer.byteLength(raw) > 16384) reject(new Error("Request too large."));
    });
    req.on("end", () => {
      if (!raw) return resolve({});
      try { resolve(JSON.parse(raw)); }
      catch { reject(new Error("Invalid JSON.")); }
    });
    req.on("error", reject);
  });
}

const PAGE = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>ORBIT Workstation</title>
<style>
*{box-sizing:border-box}body{margin:0;min-height:100vh;display:grid;place-items:center;padding:18px;background:radial-gradient(ellipse at 15% 0%,#202750,transparent 45%),#0b1020;color:#edf2ff;font:16px system-ui}main{width:min(100%,650px);padding:clamp(20px,5vw,32px);border:1px solid #283451;border-radius:18px;background:#141d32}h1{margin:0;font-size:2rem;letter-spacing:.12em}.muted{color:#aab7d1}.state{display:inline-block;margin:18px 0 8px;padding:7px 13px;border-radius:999px;background:#72551d;color:white;font-weight:700;text-transform:uppercase}.state.online{background:#16865b}label{display:block;margin:12px 0 5px;color:#aab7d1;font-size:13px}input{width:100%;padding:12px;border:1px solid #344361;border-radius:8px;background:#0d1629;color:#fff;font:inherit}button{padding:11px 16px;border:0;border-radius:8px;background:#7568ef;color:white;font:inherit;font-weight:650;cursor:pointer;margin-top:12px}button:disabled{opacity:.5;cursor:wait}button:focus-visible,input:focus-visible{outline:2px solid #aaa0ff;outline-offset:2px}.panel{margin-top:20px;padding:18px;border:1px solid #283451;border-radius:12px}.hidden{display:none!important}.error{color:#ff9dab}.reservation{display:flex;align-items:center;justify-content:space-between;gap:14px;padding:12px 0;border-top:1px solid #283451}.reservation button{white-space:nowrap;margin:0}.countdown{font-size:2rem;font-weight:750;margin:10px 0}.foot{margin-top:24px;color:#8493b1;font-size:12px}@media(max-width:480px){body{padding:10px}main{padding:20px 16px;border-radius:14px}.reservation{align-items:flex-start;flex-direction:column}.reservation button{width:100%}.countdown{font-size:1.8rem}}
</style></head><body><main>
<h1>ORBIT</h1><p class="muted">Managed workstation</p>
<div id="state" class="state" role="status" aria-live="polite">Connecting</div><p id="connection" class="muted">Checking server connection…</p><button id="retryButton" type="button">Check connection</button>
<section id="enrollPanel" class="panel hidden"><h2>Connect this PC</h2><p class="muted">Ask your administrator to open Computers, choose this workstation, and select Pair device. The code expires after a short time, so enter it here promptly. You only need to pair this PC once.</p><form id="enrollForm"><label for="pairingCode">One-time pairing code</label><input id="pairingCode" name="code" autocomplete="one-time-code" autocapitalize="off" spellcheck="false" required maxlength="64" aria-describedby="pairingHelp"><small id="pairingHelp" class="muted">Paste the code exactly as shown in the admin dashboard.</small><button id="enrollButton">Connect to ORBIT</button></form></section>\n<section id="loginPanel" class="panel hidden"><h2>Sign in</h2><p class="muted">Use your ORBIT account provided by staff.</p>
<form id="loginForm"><label>Username</label><input name="username" autocomplete="username" required maxlength="48"><label>Password</label><input name="password" type="password" autocomplete="current-password" required><button id="loginButton">Sign in</button></form>
</section>
<section id="reservationPanel" class="panel hidden"><h2>Your reservations</h2><p class="muted">Choose a reservation assigned to this computer to start your session.</p><div id="reservations"></div><button id="logoutButton" type="button">Sign out</button></section>
<section id="sessionPanel" class="panel hidden"><h2>Session active</h2><p id="sessionUser" class="muted"></p><div id="countdown" class="countdown">--:--</div><p class="muted">Time remaining · session end is checked by the ORBIT Server.</p><button id="endButton" type="button">End session</button></section>
<p id="message" role="status" class="muted"></p><p class="foot">ORBIT Windows Client · Local workstation screen</p>
</main>
<script>
"use strict";
const $=id=>document.getElementById(id);
let signedIn=false,activeSession=null,working=false,sessionExpired=false;
async function post(path,data={}){const r=await fetch(path,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(data)});const d=await r.json().catch(()=>({error:"Unexpected local response"}));if(!r.ok)throw new Error(d.error||"Request failed");return d;}
function message(value,isError=false){$("message").textContent=value||"";$("message").className=isError?"error": "muted";}
function showSession(session){
 activeSession=session||null;
 $("enrollPanel").classList.toggle("hidden",!!window.orbitEnrolled);
 $("loginPanel").classList.toggle("hidden",signedIn||!window.orbitEnrolled);
 $("reservationPanel").classList.toggle("hidden",!signedIn||!!activeSession);
 $("sessionPanel").classList.toggle("hidden",!activeSession);
 if(activeSession){const user=activeSession.display_name||activeSession.username||"ORBIT user";$("sessionUser").textContent="Signed in as "+user;}
}
async function loadReservations(){
 const data=await post("/reservations");
 const list=$("reservations");list.replaceChildren();
 if(!data.length){const p=document.createElement("p");p.className="muted";p.textContent="No active reservations are assigned to this computer. Ask staff to assign one to you.";list.append(p);return;}
 for(const item of data){
  const row=document.createElement("div");row.className="reservation";
  const label=document.createElement("span");label.textContent=new Date(item.starts_at).toLocaleString()+" – "+new Date(item.ends_at).toLocaleTimeString();
  const button=document.createElement("button");button.textContent="Start session";button.onclick=async()=>{try{button.disabled=true;await post("/start",{reservationId:item.id});signedIn=false;await poll();message("Your session has started.");}catch(e){button.disabled=false;message(e.message,true);}};
  row.append(label,button);list.append(row);
 }
}
$("enrollForm").onsubmit=async event=>{
 event.preventDefault();if(working)return;working=true;$("enrollButton").disabled=true;
 const code=new FormData(event.target).get("code");
 try{await post("/enroll",{code});event.target.reset();await poll();message("This workstation is now paired with ORBIT.");}
 catch(e){message(e.message,true);}
 finally{working=false;$("enrollButton").disabled=false;}
};
$("loginForm").onsubmit=async event=>{
 event.preventDefault();if(working)return;working=true;$("loginButton").disabled=true;
 const form=new FormData(event.target);
 try{await post("/login",{username:form.get("username"),password:form.get("password")});signedIn=true;await loadReservations();showSession(null);message("Signed in. Select your reservation.");}
 catch(e){message(e.message,true);}
 finally{working=false;$("loginButton").disabled=false;event.target.password.value="";}
};
$("logoutButton").onclick=async()=>{try{await post("/logout");signedIn=false;showSession(null);message("Signed out.");}catch(e){message(e.message,true);}};
$("endButton").onclick=async()=>{try{await post("/end");signedIn=false;showSession(null);message("Session ended.");}catch(e){message(e.message,true);}};
$("retryButton").onclick=async()=>{const b=$("retryButton");b.disabled=true;b.textContent="Checking…";try{await poll();}finally{b.disabled=false;b.textContent="Check connection";}};
async function poll(){
 try{
  const r=await fetch("/status",{cache:"no-store"});let s=await r.json();
  const expiry=s.session&&Date.parse(s.session.expires_at||s.session.expiresAt);
  if(s.session&&Number.isFinite(expiry)&&expiry<=Date.now()){
   try{
    const verified=await fetch("/session",{cache:"no-store"});
    if(!verified.ok)throw new Error("Server verification unavailable");
    const updated=await fetch("/status",{cache:"no-store"});s=await updated.json();
    sessionExpired=!!s.session;
   }catch{sessionExpired=true;}
  }else if(!s.enrolled||(!s.session&&s.connected)){sessionExpired=false;}
  window.orbitEnrolled=!!s.enrolled;
  $("state").textContent=s.status;$("state").className="state"+(s.connected?" online":"");
  $("connection").textContent=s.connected?(s.enrolled?"Connected to ORBIT Server · this PC is paired":"Connected to ORBIT Server · enter your pairing code"):(s.lastError||"Cannot reach ORBIT Server · check the server URL and that the server is running.");
  if(s.session&&!sessionExpired){signedIn=false;showSession(s.session);$("endButton").disabled=false;const sessionExpiry=Date.parse(s.session.expires_at||s.session.expiresAt);const left=Math.max(0,sessionExpiry-Date.now());const total=Math.floor(left/1000);$("countdown").textContent=String(Math.floor(total/60)).padStart(2,"0")+":"+String(total%60).padStart(2,"0");}
  else if(sessionExpired){showSession(null);$("sessionPanel").classList.remove("hidden");$("sessionUser").textContent="Session expired. Waiting for ORBIT Server confirmation."; $("countdown").textContent="00:00";$("endButton").disabled=true;$("loginPanel").classList.add("hidden");$("reservationPanel").classList.add("hidden");}
  else{showSession(null);$("endButton").disabled=false;if(s.enrolled&&!signedIn)$("loginPanel").classList.remove("hidden");if(s.lastError)message(s.lastError,true);}
 }catch(e){$("connection").textContent="Local client status unavailable";}
}
poll();setInterval(poll,1000);
</script></body></html>`;

function createLocalUi({ host = "127.0.0.1", port = 4317, getStatus, api, refreshSession = async () => {}, saveCredentials = async () => {}, onEnrolled = () => {} }) {
  if (!["127.0.0.1", "::1", "localhost"].includes(host)) {
    throw new Error("The local status UI must bind to loopback only");
  }
  const server = http.createServer(async (req, res) => {
    let requestHost;
    try { requestHost = new URL("http://" + (req.headers.host || "")).hostname; }
    catch { return sendJson(res, 403, { error: "Invalid local host." }); }
    if (!["127.0.0.1", "::1", "localhost"].includes(requestHost)) return sendJson(res, 403, { error: "Local host header rejected." });
    const pathname = new URL(req.url, "http://localhost").pathname;
    if (req.headers.origin) {
      try {
        if (new URL(req.headers.origin).host !== req.headers.host) return sendJson(res, 403, { error: "Invalid local origin." });
      } catch { return sendJson(res, 403, { error: "Invalid local origin." }); }
    }
    if (req.method === "GET" && pathname === "/") {
      res.writeHead(200, {
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "no-store",
        "Content-Security-Policy": "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'",
        "X-Content-Type-Options": "nosniff",
        "X-Frame-Options": "DENY"
      });
      return res.end(PAGE);
    }
    if (req.method === "GET" && pathname === "/status") return sendJson(res, 200, getStatus());
    if (req.method === "GET" && pathname === "/session") {
      try { await refreshSession(); return sendJson(res, 200, getStatus().session); }
      catch (error) { return sendJson(res, error.status || 503, { error: error.message }); }
    }
    if (req.method === "GET" && pathname === "/health") {
      const status = getStatus();
      return sendJson(res, 200, { ok: true, status: status.status, connected: status.connected });
    }
    if (req.method === "POST" && pathname.startsWith("/")) {
      if (!String(req.headers["content-type"] || "").toLowerCase().startsWith("application/json")) return sendJson(res, 415, { error: "JSON requests are required." });
      try {
        const data = await readJson(req);
        if (!api) throw new Error("ORBIT API is not configured.");
        if (pathname === "/enroll") {
          if (getStatus().enrolled) throw new Error("This workstation is already enrolled.");
          const result = await api.enroll(data.code);
          await saveCredentials({ deviceId: result.deviceId, deviceToken: result.deviceToken });
          onEnrolled();
          return sendJson(res, 200, { ok: true, computerName: result.computerName });
        }
        if (pathname === "/login") {
          const result = await api.login(data.username, data.password);
          return sendJson(res, 200, { user: result.user });
        }
        if (pathname === "/reservations") return sendJson(res, 200, await api.getReservations());
        if (pathname === "/start") {
          const result = await api.startSession(data.reservationId);
          await refreshSession();
          return sendJson(res, 200, result);
        }
        if (pathname === "/end") {
          const result = await api.endSession("user-ended");
          api.clearUserSession();
          await refreshSession();
          return sendJson(res, 200, result);
        }
        if (pathname === "/logout") {
          api.clearUserSession();
          return sendJson(res, 200, { ok: true });
        }
      } catch (error) {
        return sendJson(res, error.status || 400, { error: error.message });
      }
    }
    res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Not found");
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
