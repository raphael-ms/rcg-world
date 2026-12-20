import type { GameId } from "@vb/world-shared";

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

/** The world server (Colyseus). Set VITE_WORLD_SERVER for production builds. */
export const SERVER_URL = (import.meta.env.VITE_WORLD_SERVER as string | undefined) || `${location.protocol}//${location.hostname}:2567`;

/** Orla's shared avatar gallery, always same-origin through a proxy (see netlify.toml). */
export const ORLA_AVATARS_API = "/orla/api/avatars";

/** Logical view size; the canvas is this times the largest integer zoom that fits. */
export const VIEW = { width: 480, height: 270 } as const;

export const FONT = '"Press Start 2P", monospace';
