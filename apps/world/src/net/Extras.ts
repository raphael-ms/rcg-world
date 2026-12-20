import { AVATAR_OPTIONS, AVATAR_PARTS, parseLook, type CustomParts } from "@vb/world-shared";
import { ORLA_AVATARS_API } from "../config.ts";

/**
 * Extras are the avatars people make in Orla's avatar builder, shared through
 * Orla's gallery (Netlify Blobs). This store reads that gallery and can add to
 * it, in the same localStorage format as Orla (orla/src/avatars/Avatars.ts), so
 * on games.rapha-marques.com an extra made here can be edited in Orla too.
 */
export interface Extra extends CustomParts {
  id: string;
  name: string;
  from: string;
  at?: number;
}

interface Store {
  mine: Record<string, { token: string; pending: boolean }>;
  list: Extra[];
}

const KEY = "orla-avatars-v1";
export const EXTRA_NAME_MAX = 10;

function rand(n: number): string {
  const a = new Uint8Array(n);
  crypto.getRandomValues(a);
  return Array.from(a, (b) => (b % 36).toString(36)).join("");
}

/** Orla's name rule: A-Z, 0-9 and spaces, up to 10, accents dropped. */
export function cleanExtraName(s: string): string {
  return s
    .toUpperCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^A-Z0-9 ]/g, "")
    .replace(/\s+/g, " ")
    .trimStart()
    .slice(0, EXTRA_NAME_MAX);
}

function valid(a: unknown): a is Extra {
  if (!a || typeof a !== "object") return false;
  const o = a as Record<string, unknown>;
  return typeof o.id === "string" && typeof o.name === "string" && !!o.name.trim() && !!parseLook({ ...o, kind: "custom" });
}

export const partsOf = (e: CustomParts): CustomParts =>
  Object.fromEntries(AVATAR_PARTS.map((k) => [k, e[k]])) as unknown as CustomParts;

class ExtrasStore {
  private s: Store = { mine: {}, list: [] };

  constructor() {
    try {
      const raw = JSON.parse(localStorage.getItem(KEY) ?? "null");
      if (raw && typeof raw === "object") {
        this.s.mine = raw.mine && typeof raw.mine === "object" ? raw.mine : {};
        this.s.list = Array.isArray(raw.list) ? raw.list.filter(valid) : [];
      }
    } catch {
      /* corrupt storage: start fresh */
    }
  }

  private persist(): void {
    try {
      localStorage.setItem(KEY, JSON.stringify(this.s));
    } catch {
      /* private mode: still works this session */
    }
  }

  isMine(id: string): boolean {
    return !!this.s.mine[id];
  }

  /** Mine first, newest first, then everyone else's. */
  all(): Extra[] {
    const byNew = (a: Extra, b: Extra) => (b.at ?? 0) - (a.at ?? 0);
    return [...this.s.list.filter((a) => this.isMine(a.id)).sort(byNew), ...this.s.list.filter((a) => !this.isMine(a.id)).sort(byNew)];
  }

  random(): CustomParts {
    const pick = <T>(l: readonly T[]) => l[Math.floor(Math.random() * l.length)]!;
    return {
      skin: pick(AVATAR_OPTIONS.skin),
      style: pick(AVATAR_OPTIONS.style),
      hair: pick(AVATAR_OPTIONS.hair),
      shirt: pick(AVATAR_OPTIONS.shirt),
      pants: pick(AVATAR_OPTIONS.pants),
      eyes: Math.random() < 0.7 ? "none" : pick(AVATAR_OPTIONS.eyes),
      extra: Math.random() < 0.85 ? "none" : "headphones",
    };
  }

  /** Save an extra here and, if `share`, add it to Orla's gallery. Returns the saved extra. */
  save(parts: CustomParts, name: string, share: boolean, id?: string): Extra {
    const extra: Extra = {
      ...partsOf(parts),
      id: id ?? `${Date.now().toString(36)}-${rand(10)}`,
      name: cleanExtraName(name).trim() || "VISITANTE",
      from: "BR",
      at: Date.now(),
    };
    if (!this.s.mine[extra.id]) this.s.mine[extra.id] = { token: rand(24), pending: share };
    else if (share) this.s.mine[extra.id]!.pending = true;
    this.s.list = [extra, ...this.s.list.filter((x) => x.id !== extra.id)];
    this.persist();
    if (share) void this.flush();
    return extra;
  }

  /** Fetch Orla's gallery; resolves true if it came from the internet. */
  async refresh(): Promise<boolean> {
    await this.flush();
    try {
      const r = await fetch(ORLA_AVATARS_API, { signal: AbortSignal.timeout(8000) });
      if (!r.ok) return false;
      const data = await r.json();
      const remote: Extra[] = Array.isArray(data?.avatars) ? data.avatars.filter(valid) : [];
      const ids = new Set(remote.map((a) => a.id));
      const local = this.s.list.filter((a) => this.isMine(a.id) && (this.s.mine[a.id]!.pending || !ids.has(a.id)));
      const localIds = new Set(local.map((a) => a.id));
      this.s.list = [...local, ...remote.filter((a) => !localIds.has(a.id))];
      this.persist();
      return true;
    } catch {
      return false;
    }
  }

  private flushing = false;
  private async flush(): Promise<void> {
    if (this.flushing) return;
    this.flushing = true;
    try {
      for (const [id, m] of Object.entries(this.s.mine)) {
        if (!m.pending) continue;
        const extra = this.s.list.find((a) => a.id === id);
        if (!extra) continue;
        const { at: _at, ...avatar } = extra;
        try {
          const r = await fetch(ORLA_AVATARS_API, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ avatar, token: m.token }),
            signal: AbortSignal.timeout(8000),
          });
          if (r.ok || (r.status >= 400 && r.status < 500)) m.pending = false;
        } catch {
          /* offline: retried next time */
        }
      }
      this.persist();
    } finally {
      this.flushing = false;
    }
  }
}

export const Extras = new ExtrasStore();
