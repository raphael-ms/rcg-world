import { WORLD_PATH, type GameId } from "@vb/world-shared";

/** The hub every game lives under. Off the hub (dev, previews) links point at it. */
const HUB = "https://games.rapha-marques.com";
const onHub = location.hostname === new URL(HUB).hostname;
const hubUrl = (path: string) => (onHub ? path : HUB + path);

export interface GameLink {
  title: string;
  blurb: string;
  url: string;
  /** False until the game is deployed: its cabinet says "coming soon". */
  ready: boolean;
}

const battleUrl = import.meta.env.VITE_BATTLE_URL as string | undefined;

export const GAMES: Record<GameId, GameLink> = {
  orla: { title: "Orla's Christmas Eve", blurb: "Natal co-op com a Orla e a Doca", url: hubUrl("/orla/"), ready: true },
  traffic: { title: "Traffic Lights", blurb: "Controle os sinais da cidade", url: hubUrl("/traffic-lights/"), ready: true },
  battle: { title: "Visconde Battle", blurb: "Bombas e caos na arena", url: battleUrl || hubUrl("/visconde-battle/"), ready: !!battleUrl },
};

/**
 * The game server's WebSocket URL, the same VITE_SERVER_URL as the Visconde Battle client
 * (for example wss://visconde-battle.fly.dev). The world lives on its /world path.
 */
export function worldSocketUrl(): string {
  const env = (import.meta.env.VITE_SERVER_URL as string | undefined)?.replace(/\/+$/, "");
  const base = env || `${location.protocol === "https:" ? "wss" : "ws"}://${location.hostname}:2567`;
  return base + WORLD_PATH;
}

/** Orla's shared avatar gallery, always same-origin through a proxy (see netlify.toml). */
export const ORLA_AVATARS_API = "/orla/api/avatars";

/** Logical view size; the canvas is this times the largest integer zoom that fits. */
export const VIEW = { width: 480, height: 270 } as const;

export const FONT = '"Press Start 2P", monospace';
