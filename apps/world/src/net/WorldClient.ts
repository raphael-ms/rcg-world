import { Client, type Room } from "@colyseus/sdk";
import type { AreaId, ClientMessages, GameId, Look, ServerMessages } from "@vb/world-shared";
import { SERVER_URL } from "../config.ts";

type Handler<T> = (msg: T) => void;
type Events = ServerMessages & { status: ConnectionStatus };

export type ConnectionStatus = "connecting" | "online" | "reconnecting" | "offline";

/** Why joining failed, in words the picker can show. */
export class JoinError extends Error {
  constructor(readonly code: "taken" | "bad-look" | "unreachable", message: string) {
    super(message);
  }
}

/**
 * The connection to the world server. Without a server the world still works
 * for walking around alone ("offline"), so a sleeping host never blocks it.
 */
export class WorldClient {
  private room: Room | null = null;
  private handlers = new Map<string, Set<Handler<any>>>();
  status: ConnectionStatus = "offline";

  get id(): string | null {
    return this.room?.sessionId ?? null;
  }

  async join(name: string, look: Look): Promise<void> {
    this.setStatus("connecting");
    const client = new Client(SERVER_URL);
    try {
      // the host may be asleep (free plans): give it time to wake up
      this.room = await withTimeout(client.joinOrCreate("world", { name, look, device: deviceId() }), 45_000);
    } catch (e) {
      this.setStatus("offline");
      const msg = e instanceof Error ? e.message : String(e);
      if (/taken/.test(msg)) throw new JoinError("taken", "Esse personagem já está online.");
      if (/bad-look/.test(msg)) throw new JoinError("bad-look", "Visual inválido.");
      throw new JoinError("unreachable", "Servidor fora do ar.");
    }
    const room = this.room;
    room.onMessage("*", (type, msg) => this.emit(String(type) as keyof Events, msg));
    room.onDrop(() => this.setStatus("reconnecting"));
    room.onReconnect(() => this.setStatus("online"));
    room.onLeave(() => {
      this.room = null;
      this.setStatus("offline");
    });
    this.setStatus("online");
  }

  leave(): void {
    void this.room?.leave();
    this.room = null;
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

  private send<K extends keyof ClientMessages>(type: K, msg: ClientMessages[K]): void {
    if (this.status === "online") this.room?.send(type, msg);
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
    this.send("look", { name, look });
  }

  playing(game: GameId | null): void {
    this.send("playing", { game });
  }
}

/** A random id for this browser, so a refresh replaces its old seat instead of being "taken". */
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

function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error("timeout")), ms);
    p.then(
      (v) => (clearTimeout(t), resolve(v)),
      (e) => (clearTimeout(t), reject(e)),
    );
  });
}
