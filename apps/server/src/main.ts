import { defineRoom, defineServer } from "@colyseus/core";
import { WebSocketTransport } from "@colyseus/ws-transport";
import { WorldRoom } from "./world/WorldRoom.ts";

/**
 * The Visconde game server. For now it hosts the open world ("world" room);
 * milestone 4 adds the battle rooms next to it.
 */
export function createServer() {
  return defineServer({
    transport: new WebSocketTransport({ pingInterval: 10_000 }),
    greet: false,
    rooms: {
      world: defineRoom(WorldRoom),
    },
    express: (app) => {
      app.get("/health", (_req: unknown, res: { json(body: unknown): void }) => {
        res.json({ ok: true });
      });
    },
  });
}

const isMain = import.meta.url === `file://${process.argv[1]}`;
if (isMain) {
  const port = Number(process.env.PORT ?? 2567);
  const server = createServer();
  await server.listen(port, "0.0.0.0");
  console.log(`visconde server listening on :${port}`);
}
