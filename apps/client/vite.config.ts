import { defineConfig } from "vite";

export default defineConfig({
  // Relative asset paths, so the game also works under a path such as games.rapha-marques.com/visconde-battle/.
  base: "./",
  server: { port: 5173, host: true },
  build: { target: "es2022", chunkSizeWarningLimit: 2000 },
});
