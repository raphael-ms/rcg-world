# Praça do Visconde: the open world

A small online world where the group walks around and chats, and each building is a room that leads into one of the games: **Orla's Christmas Eve**, **Traffic Lights** and **Visconde Battle**.

- **Who you can be:** one of the 9 Visconde crew (each can be online only once), or an **extra**: a visitor made in the avatar builder. Extras are shared with Orla's avatar gallery (the same Netlify Blobs list as `orla-christmas.netlify.app/api/avatars`), so a visitor made in Orla's builder can walk the plaza, and a visitor made here appears in Orla's gallery. Sharing is a checkbox in the builder.
- **The plaza:** Praça do Visconde, with a fountain square, two little parks and a mirror (walk up to it and press E to change your look).
- **The rooms:** Casa da Orla (the TV launches Orla's Christmas Eve), Central de Tráfego (the control desk launches Traffic Lights) and Arena Visconde (the arcade cabinets launch Visconde Battle; they say "em breve" until the game is deployed). Above each door is the number of people inside.
- **Chat:** press Enter, type, press Enter. Messages go to everyone in the same area, as a speech bubble and in the chat log. Newcomers see the area's last 30 lines.
- **Playing:** a game opens in a new tab and your name tag shows "jogando" until you come back to the world's tab.

## Run it locally

```bash
pnpm install
pnpm dev:server   # world server on :2567
pnpm dev:world    # world client on http://localhost:5180
```

Open the client in two browser windows (one normal, one private) to see two people. Without the server the world still opens in offline mode: you walk alone and the status box offers to reconnect.

In dev, `/orla/*` is proxied to Orla's live site, so the extras gallery is the real one: **creating an extra with "Mostrar na galeria" ticked adds it to Orla's real gallery.** Untick it while testing.

## How it fits together

| Part | Where | What |
| --- | --- | --- |
| Maps, collision, protocol | `packages/world` | ASCII maps, doors, spawn points, look and chat validation, shared by client and server. Tested with Vitest. |
| World room | `apps/server/src/world/WorldRoom.ts` | Colyseus room. Clients move themselves; the server checks speed, walls and doors, cleans and rate-limits chat, keeps chat history per area. |
| Client | `apps/world` | Vite + Phaser. Picker and builder (DOM), world scene, HUD. Remote players are drawn 150 ms in the past and interpolated. |

The game server is the same `apps/server` that milestone 4 will extend with battle rooms, so one deployment serves both.

### Edit the maps

Every area is an ASCII grid in `packages/world/src/maps.ts`, with a legend at the top of the file. Change a row, keep every row the same length, and run `pnpm test`: the tests check that each map is closed, that every door, game and mirror can be reached, and that each room's entrance is clear.

### Add a game room

1. Add a building letter and a door `d` below it on the plaza, plus a new area with an exit `e` and some `G` tiles.
2. Add the area to `AREAS` and `BUILDINGS`, and the game to `GameId` and `GAMES` in `apps/world/src/config.ts`.
3. Draw the façade and the game machine in `apps/world/src/gfx/worldArt.ts`.

## Deploy

The client is a static site on Netlify, served at `games.rapha-marques.com/world/` like the other games. The server needs a host that keeps WebSockets open, which Netlify can't do.

### 1. The server (pick one)

**Fly.io, São Paulo (recommended).** Low ping from Macaé and always on, at about US$2–5 a month. It is also where the handover plans to host Visconde Battle's online rooms.

```bash
brew install flyctl
fly auth login
fly launch --no-deploy --copy-config --name <a-unique-name>   # keeps fly.toml (region gru)
fly deploy
fly scale count 1    # exactly one machine: the world lives in its memory
```

**Render, free.** No new account if you already use Render for Orla's party server. Render dashboard → New → Blueprint → this repo (`render.yaml`). It sleeps after 15 minutes idle and takes about a minute to wake; the client shows "Conectando…" meanwhile.

Check it with `curl https://<server>/health` → `{"ok":true}`.

### 2. The client on Netlify

1. Push this repo to GitHub.
2. Netlify → Add new site → Import from Git → this repo. Set **Base directory** to `apps/world`; the rest comes from `apps/world/netlify.toml`.
3. Site configuration → Environment variables: `VITE_WORLD_SERVER = https://<server>` (from step 1). When Visconde Battle is online, also set `VITE_BATTLE_URL` to its address to open the arcade cabinets.
4. Deploy. On its own URL (`<site>.netlify.app`) the world already works.

### 3. Put it on games.rapha-marques.com

In the hub project (`~/personal/games/netlify.toml`), add a block next to Orla's and Traffic Lights', then deploy the hub:

```toml
[[edge_functions]]
  path = "/world"
  function = "add-slash"

[[redirects]]
  from = "/world/*"
  to = "https://<site>.netlify.app/:splat"
  status = 200
  force = true
```

Behind the hub, the world reaches Orla's avatar gallery through the hub's own `/orla/*` proxy (same origin, so no CORS changes are needed in Orla). Consider adding a "Praça do Visconde" card to `site/index.html`, or making the world the hub's front door.

### Privacy

As with the game, the crew are real friends: the world is `noindex`, and it is meant to be shared by link. Anyone with the link can join and chat; there are no accounts.
