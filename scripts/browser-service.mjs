import { spawn } from "node:child_process";
import { mkdir, access } from "node:fs/promises";
import { resolve } from "node:path";
import { tmpdir } from "node:os";

const port = 9223;
const endpoint = `http://127.0.0.1:${port}`;
const candidates = [process.env.SCOUT_CHROME_PATH, "C:/Program Files/Google/Chrome/Application/chrome.exe", "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", "/usr/bin/google-chrome", "/usr/bin/chromium"].filter(Boolean);
let executable;
for (const path of candidates) { try { await access(path); executable = path; break; } catch {} }
if (!executable) throw new Error("Chrome/Edge not found. Set SCOUT_CHROME_PATH to its executable.");
try { const existing = await fetch(`${endpoint}/json/version`, { signal: AbortSignal.timeout(1000) }); if (existing.ok) throw new Error("SCOUT_PORT_OCCUPIED"); }
catch (error) { if (error.message === "SCOUT_PORT_OCCUPIED") throw new Error("Port 9223 is already in use. Stop the previous Scout browser service before starting another."); }
const profile = resolve(tmpdir(), "scout-live-browser-profile");
await mkdir(profile, { recursive: true });
const chrome = spawn(executable, ["--headless=new", `--remote-debugging-port=${port}`, "--remote-debugging-address=127.0.0.1", `--user-data-dir=${profile}`, "--no-first-run", "--no-default-browser-check", "--window-size=1440,1000", "about:blank"], { windowsHide: true, stdio: "ignore" });
let mcp;
let stopping = false;
function stop() { if (stopping) return; stopping = true; mcp?.kill(); chrome.kill(); }
process.on("SIGINT", () => { stop(); process.exit(0); });
process.on("SIGTERM", () => { stop(); process.exit(0); });
process.on("exit", stop);
chrome.on("error", error => { console.error(error.message); stop(); process.exitCode = 1; });
let ready = false;
for (let attempt = 0; attempt < 40; attempt++) {
  try { const response = await fetch(`${endpoint}/json/version`, { signal: AbortSignal.timeout(1000) }); if (response.ok) { ready = true; break; } } catch {}
  await new Promise(resolve => setTimeout(resolve,250));
}
if (!ready) { stop(); throw new Error("Chrome's live streaming endpoint did not start."); }
mcp = spawn("bun", ["x", "@playwright/mcp", "--port", "8932", "--host", "127.0.0.1", "--cdp-endpoint", endpoint, "--shared-browser-context", "--viewport-size", "1440,1000"], { windowsHide: true, stdio: "inherit" });
mcp.on("error", error => { console.error(error.message); stop(); process.exitCode = 1; });
mcp.on("exit", code => { stop(); process.exitCode = code || 0; });
console.log("Scout live browser: CDP 127.0.0.1:9223 · Playwright MCP 127.0.0.1:8932");
