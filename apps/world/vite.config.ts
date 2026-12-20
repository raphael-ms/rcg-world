import { defineConfig } from "vite";

// Served at games.rapha-marques.com/world/, so every asset path is relative.
// In dev, /orla/* goes to Orla's site so the shared avatar gallery works same-origin,
// exactly as it does behind the games.rapha-marques.com proxy.
export default defineConfig({
  base: "./",
  server: {
    port: 5180,
    host: true,
    proxy: {
      "/orla": { target: "https://orla-christmas.netlify.app", changeOrigin: true, rewrite: (p) => p.replace(/^\/orla/, "") },
    },
  },
  build: { target: "es2022", chunkSizeWarningLimit: 2000 },
});
