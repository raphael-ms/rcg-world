import { DEFAULT_PORT } from "@vb/protocol";
import { createServer } from "./server.ts";

const port = Number(process.env.PORT ?? DEFAULT_PORT);
const origins = (process.env.ALLOWED_ORIGINS ?? "").split(",").map((s) => s.trim()).filter(Boolean);
const server = await createServer(port, origins);
console.log(`visconde-battle server on :${server.port}${origins.length ? ` (origins: ${origins.join(", ")})` : ""}`);
