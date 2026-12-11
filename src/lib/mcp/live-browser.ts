type Pending = { resolve: (value: Record<string, unknown>) => void; reject: (error: Error) => void; timer: ReturnType<typeof setTimeout> };
export class LiveCdp {
  private socket: WebSocket;
  private nextId = 0;
  private pending = new Map<number,Pending>();
  onEvent: (message: { method?: string; params?: Record<string, unknown>; sessionId?: string }) => void = () => {};
  onClose: () => void = () => {};
  private constructor(socket: WebSocket) {
    this.socket = socket;
    socket.addEventListener("message", event => {
      const message = JSON.parse(String(event.data));
      const pending = this.pending.get(message.id);
      if (pending) { clearTimeout(pending.timer); this.pending.delete(message.id); if (message.error) pending.reject(new Error(message.error.message)); else pending.resolve(message.result || {}); }
      else this.onEvent(message);
    });
    socket.addEventListener("close", () => {
      for (const item of this.pending.values()) { clearTimeout(item.timer); item.reject(new Error("Live browser disconnected")); }
      this.pending.clear(); this.onClose();
    });
  }
  static async connect() {
    const endpoint = process.env.PLAYWRIGHT_CDP_URL || "http://127.0.0.1:9223";
    const response = await fetch(`${endpoint}/json/version`, { cache: "no-store", signal: AbortSignal.timeout(2000) });
    if (!response.ok) throw new Error("Live browser service is unavailable");
    const version = await response.json();
    const socket = new WebSocket(version.webSocketDebuggerUrl);
    await new Promise<void>((resolve,reject) => {
      const timer = setTimeout(() => { socket.close(); reject(new Error("Live browser connection timed out")); },3000);
      socket.addEventListener("open", () => { clearTimeout(timer); resolve(); },{once:true});
      socket.addEventListener("error", () => { clearTimeout(timer); reject(new Error("Live browser connection failed")); },{once:true});
    });
    return new LiveCdp(socket);
  }
  send(method: string, params: Record<string, unknown> = {}, sessionId?: string): Promise<Record<string, unknown>> {
    const id = ++this.nextId;
    return new Promise((resolve,reject) => {
      if (this.socket.readyState !== WebSocket.OPEN) { reject(new Error("Live browser is not connected")); return; }
      const timer = setTimeout(() => { this.pending.delete(id); reject(new Error(`${method} timed out`)); },5000);
      this.pending.set(id,{resolve,reject,timer});
      this.socket.send(JSON.stringify({id,method,params,sessionId}));
    });
  }
  close() { this.socket.close(); }
}
