import type { WebSocket } from "ws";
import type { World, WorldPeer } from "./World.ts";

/** Connect one WebSocket (on the /world path) to the world. */
export function attachWorld(world: World, ws: WebSocket): void {
  let seat: string | null = null;
  const peer: WorldPeer = {
    send(msg) {
      if (ws.readyState === ws.OPEN) ws.send(JSON.stringify(msg));
    },
    close() {
      ws.close(4000, "replaced");
    },
  };
  ws.on("message", (raw) => {
    let msg: unknown;
    try {
      msg = JSON.parse(String(raw));
    } catch {
      return;
    }
    seat = world.receive(peer, seat, msg);
  });
  ws.on("close", () => world.drop(peer, seat));
}
