import { DEFAULT_PORT, type ClientMsg, type ServerMsg } from "@vb/protocol";

export function serverUrl(): string {
  const env = import.meta.env.VITE_SERVER_URL as string | undefined;
  if (env) return env;
  const proto = location.protocol === "https:" ? "wss" : "ws";
  return `${proto}://${location.hostname}:${DEFAULT_PORT}`;
}

type Listener = (msg: ServerMsg) => void;

const SESSION_KEY = "vb-session";

/**
 * One WebSocket to the game server, shared by the online scenes. If the socket drops while
 * in a room, it reconnects and rejoins with the saved token for up to 30 seconds.
 */
export class Connection {
  private ws: WebSocket | null = null;
  private listeners = new Set<Listener>();
  private retryUntil = 0;
  private closedByUser = false;
  code: string | null = null;
  token: string | null = null;
  status: "idle" | "connecting" | "open" | "reconnecting" | "closed" = "idle";
  rtt = 0;

  constructor(private url = serverUrl()) {}

  on(fn: Listener): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private emit(msg: ServerMsg): void {
    for (const fn of [...this.listeners]) fn(msg);
  }

  /** Open the socket and send a first message once connected. */
  open(first: ClientMsg): void {
    this.closedByUser = false;
    this.status = this.status === "reconnecting" ? "reconnecting" : "connecting";
    const ws = new WebSocket(this.url);
    this.ws = ws;
    ws.onopen = () => {
      this.status = "open";
      ws.send(JSON.stringify(first));
    };
    ws.onmessage = (e) => {
      const msg = JSON.parse(String(e.data)) as ServerMsg;
      if (msg.t === "joined") {
        this.code = msg.code;
        this.token = msg.token;
        sessionStorage.setItem(SESSION_KEY, JSON.stringify({ code: msg.code, token: msg.token }));
        this.retryUntil = 0;
      } else if (msg.t === "pong") this.rtt = performance.now() - msg.at;
      this.emit(msg);
    };
    ws.onclose = () => {
      if (this.ws !== ws) return;
      this.ws = null;
      if (this.closedByUser || !this.code || !this.token) {
        this.status = "closed";
        this.emit({ t: "error", message: "Conexão encerrada" });
        return;
      }
      this.retryUntil ||= Date.now() + 30_000;
      if (Date.now() > this.retryUntil) {
        this.status = "closed";
        this.emit({ t: "error", message: "Conexão perdida" });
        return;
      }
      this.status = "reconnecting";
      setTimeout(() => this.open({ t: "rejoin", code: this.code!, token: this.token! }), 1500);
    };
  }

  send(msg: ClientMsg): void {
    if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(msg));
  }

  ping(): void {
    this.send({ t: "ping", at: performance.now() });
  }

  close(): void {
    this.closedByUser = true;
    this.send({ t: "leave" });
    this.ws?.close();
    this.ws = null;
    this.code = null;
    this.token = null;
    sessionStorage.removeItem(SESSION_KEY);
    this.status = "closed";
  }

  /** A room this tab was in before a reload, if any. */
  static savedSession(): { code: string; token: string } | null {
    try {
      return JSON.parse(sessionStorage.getItem(SESSION_KEY) ?? "null");
    } catch {
      return null;
    }
  }
}

let shared: Connection | null = null;
export function connection(): Connection {
  return (shared ??= new Connection());
}
export function resetConnection(): Connection {
  shared?.close();
  shared = new Connection();
  return shared;
}
