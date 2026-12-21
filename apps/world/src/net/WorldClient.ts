import type { AreaId, ClientMessages, GameId, JoinErrorCode, Look, PongAction, PongState, ServerMessages, WorldServerMsg } from "@vb/world-shared";
import { worldSocketUrl } from "../config.ts";

type Handler<T> = (msg: T) => void;
type Events = ServerMessages & { status: ConnectionStatus };

export type ConnectionStatus = "connecting" | "online" | "reconnecting" | "offline";

/** Why joining failed, in words the picker can show. */
export class JoinError extends Error {
  constructor(readonly code: JoinErrorCode | "unreachable", message: string) {
    super(message);
  }
}

const MESSAGES: Record<JoinErrorCode | "unreachable", string> = {
  taken: "Esse personagem já está online.",
  "bad-look": "Visual inválido.",
  full: "A praça está lotada. Tente daqui a pouco.",
  unreachable: "Servidor fora do ar.",
};

/** How long to keep trying to reach a server that may be waking up. */
const WAKE_MS = 45_000;

/**
 * The connection to the world on the game server. If the socket drops it
 * reconnects by itself and the server gives the seat back (same device id).
 * Without a server the world still works for walking around alone ("offline").
 */
export class WorldClient {
  private ws: WebSocket | null = null;
  private handlers = new Map<string, Set<Handler<any>>>();
  private identity: { name: string; look: Look } | null = null;
  private retry = 0;
  private retryTimer = 0;
  private pingTimer = 0;
  id: string | null = null;
  status: ConnectionStatus = "offline";
  /** The latest welcome, for a scene that starts after it arrived. */
  lastWelcome: ServerMessages["welcome"] | null = null;
  /** The table tennis table as last heard, and when. Null if this server has none. */
  lastTable: { state: PongState; at: number } | null = null;

  /** Join the world; resolves once the server says welcome. */
  join(name: string, look: Look): Promise<void> {
    this.identity = { name, look };
    this.setStatus("connecting");
    const deadline = Date.now() + WAKE_MS;
    return new Promise((resolve, reject) => {
      const attempt = () => {
        this.open(
          () => resolve(),
          (code) => {
            if (code === "unreachable" && Date.now() < deadline) {
              this.retryTimer = window.setTimeout(attempt, 2000);
              return;
            }
            this.identity = null;
            this.setStatus("offline");
            reject(new JoinError(code, MESSAGES[code]));
          },
        );
      };
      attempt();
    });
  }

  /** One socket: join on open; settle on welcome or error; reconnect if it drops later. */
  private open(onWelcome: () => void, onFail: (code: JoinErrorCode | "unreachable") => void): void {
    const ident = this.identity;
    if (!ident) return;
    let settled = false;
    let ws: WebSocket;
    try {
      ws = new WebSocket(worldSocketUrl());
    } catch {
      onFail("unreachable");
      return;
    }
    this.ws = ws;
    this.lastTable = null;
    ws.onopen = () => ws.send(JSON.stringify({ t: "join", d: { ...ident, device: deviceId() } }));
    ws.onmessage = (e) => {
      let msg: WorldServerMsg;
      try {
        msg = JSON.parse(String(e.data));
      } catch {
        return;
      }
      if (msg.t === "pong") return;
      if (msg.t === "error") {
        if (!settled) {
          settled = true;
          ws.onclose = null;
          ws.close();
          onFail(msg.d.code);
        }
        return;
      }
      if (msg.t === "welcome") {
        this.id = msg.d.you;
        this.lastWelcome = msg.d;
        this.retry = 0;
        this.setStatus("online");
        this.startPing();
        if (!settled) {
          settled = true;
          onWelcome();
        }
      }
      if (msg.t === "table") this.lastTable = { state: msg.d, at: performance.now() };
      this.emit(msg.t, msg.d as never);
    };
    ws.onclose = () => {
      this.ws = null;
      window.clearInterval(this.pingTimer);
      if (!settled) {
        settled = true;
        onFail("unreachable");
        return;
      }
      if (this.identity) this.reconnect();
    };
  }

  /** The socket dropped after joining: keep trying, the seat is held on the server. */
  private reconnect(): void {
    this.setStatus("reconnecting");
    window.clearTimeout(this.retryTimer);
    const delay = Math.min(5000, 500 * 2 ** this.retry++);
    this.retryTimer = window.setTimeout(() => {
      this.open(
        () => {},
        (code) => {
          if (code === "unreachable" && this.retry < 12) this.reconnect();
          else {
            this.identity = null;
            this.setStatus("offline");
          }
        },
      );
    }, delay);
  }

  /** Keep the socket warm through proxies that close idle connections. */
  private startPing(): void {
    window.clearInterval(this.pingTimer);
    this.pingTimer = window.setInterval(() => this.ws?.readyState === WebSocket.OPEN && this.ws.send('{"t":"ping"}'), 20_000);
  }

  leave(): void {
    this.identity = null;
    window.clearTimeout(this.retryTimer);
    this.ws?.close();
    this.ws = null;
    this.setStatus("offline");
  }

  on<K extends keyof Events>(type: K, fn: Handler<Events[K]>): () => void {
    let set = this.handlers.get(type);
    if (!set) this.handlers.set(type, (set = new Set()));
    set.add(fn);
    return () => set.delete(fn);
  }

  private emit<K extends keyof Events>(type: K, msg: Events[K]): void {
    this.handlers.get(type)?.forEach((fn) => fn(msg));
  }

  private setStatus(s: ConnectionStatus): void {
    this.status = s;
    this.emit("status", s);
  }

  private send<K extends keyof ClientMessages>(t: K, d: ClientMessages[K]): void {
    if (this.status === "online" && this.ws?.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify({ t, d }));
  }

  move(m: ClientMessages["move"]): void {
    this.send("move", m);
  }

  chat(text: string): void {
    this.send("chat", { text });
  }

  travel(to: AreaId): void {
    this.send("travel", { to });
  }

  setLook(name: string, look: Look): void {
    if (this.identity) this.identity = { name, look };
    this.send("look", { name, look });
  }

  typing(on: boolean): void {
    this.send("typing", { on });
  }

  emote(e: number): void {
    this.send("emote", { e });
  }

  drink(): void {
    this.send("drink", {});
  }

  kick(): void {
    this.send("kick", {});
  }

  meet(withId: string, kind: number): void {
    this.send("meet", { with: withId, kind });
  }

  table(act: PongAction): void {
    this.send("table", { do: act });
  }

  pad(y: number): void {
    this.send("pad", { y });
  }

  playing(game: GameId | null): void {
    this.send("playing", { game });
  }

  /** Ask for the arena's shared battle room; resolves with its code, or null if it doesn't come. */
  battleRoom(timeoutMs = 4000): Promise<string | null> {
    if (this.status !== "online") return Promise.resolve(null);
    return new Promise((resolve) => {
      const off = this.on("battleRoom", ({ code }) => {
        off();
        clearTimeout(timer);
        resolve(code);
      });
      const timer = window.setTimeout(() => {
        off();
        resolve(null);
      }, timeoutMs);
      this.send("battle", {});
    });
  }
}

/** A random id for this browser, so a refresh or a dropped connection gets its seat back. */
function deviceId(): string {
  const KEY = "visconde-world-device";
  let id = "";
  try {
    id = localStorage.getItem(KEY) ?? "";
  } catch {
    /* private mode */
  }
  if (!/^[a-z0-9]{8,40}$/.test(id)) {
    const a = new Uint8Array(16);
    crypto.getRandomValues(a);
    id = Array.from(a, (b) => (b % 36).toString(36)).join("");
    try {
      localStorage.setItem(KEY, id);
    } catch {
      /* this session only */
    }
  }
  return id;
}
