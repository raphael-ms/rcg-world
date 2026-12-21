# Praça do Visconde: the open world

A small online world where the group walks around and chats, and each building is a room that leads into one of the games: **Orla's Christmas Eve**, **Traffic Lights** and **Visconde Battle**.

- **Who you can be:** one of the 9 Visconde crew (each can be online only once), or an **extra**: a visitor made in the avatar builder. Extras are shared with Orla's avatar gallery (the same Netlify Blobs list as `orla-christmas.netlify.app/api/avatars`), so a visitor made in Orla's builder can walk the plaza, and a visitor made here appears in Orla's gallery. Sharing is a checkbox in the builder.
- **The plaza:** Praça do Visconde, with a fountain square, two little parks and a mirror (walk up to it and press E to change your look).
- **The rooms:** Casa da Orla (the TV launches Orla's Christmas Eve), Central de Tráfego (the control desk launches Traffic Lights) and Arena Visconde (the arcade cabinets launch Visconde Battle, live at games.rapha-marques.com/visconde-battle/). Above each door is the number of people inside.
- **More places:** a street below the fountain with the **Igreja do Visconde** (pews, altar, stained glass), the **Salão do Marcão** (DJ booth, speakers, a lit dance floor, cake and guaraná) and the **Casa de Tia Lila**.
- **Tia Lila's juice:** at her counter, E drinks a *Suco com água de bica*: you hop with a smile and your tag says "feliz" for a minute, and the room's chat tells everyone. Easter egg: when **Arthur** drinks it he turns into the **Búfalo Animal** for 45 s (sprite, roar, catchphrase), seen by everyone, even back in the plaza. The server decides who becomes what (`World.onDrink`).
- **Football:** a fenced court below the street, entered through the gate in its top fence. The ball is shared and runs on the server: walk into it to dribble, E kicks it away from your feet. A ball in a net scores for the other side, the scoreboard over the court updates, the plaza's chat announces "GOOOL de ...", and the ball goes back to the middle. The score lasts until the server restarts.
- **Meeting someone:** stand next to another person and the prompt offers **E · Toca aqui** (high five) or **Q · Abraço** (hug). Both of you pop the emote and the room's chat says so. On the court, E kicks if the ball is closer; Q still hugs.
- **Chat:** press Enter, type, press Enter. Messages go to everyone in the same area, as a speech bubble and in the chat log. Newcomers see the area's last 30 lines.
- **Playing:** a game opens in a new tab and your name tag shows "jogando" until you come back to the world's tab.
- **Playing together:** at the arena's cabinets, E asks the server for the arena's shared Visconde Battle room. The server reuses the arena lobby while it's still open (or opens a new one) and keeps it alive for 90 s, so everyone who presses E lands in the same room (`/visconde-battle/?room=CODE`). The arena's chat announces the code.
- **Who's online:** click the status box (`online · N pessoas +`) for the list of everyone online and where they are, or which game they're playing.
- **Table tennis:** walk up to the table in the plaza, by the mirror, and press E. You play a robot until someone else presses E and takes its place (the score starts again). Move the racket with ↑ ↓, W S, the mouse or a finger; space, a click or the button serves. The ball leaves the racket at an angle that depends on how far from its centre you hit it. Swing just before the ball arrives to smash: faster, but off the racket's edge it can fly out. First to 11, two ahead. Everyone in the plaza sees the match live on the table. Esc leaves; 45 s without touching anything gives up the side. Offline you can still play the robot.
- **Emotes:** keys 1–4, or the buttons over the chat, pop 👋 😂 ❤️ 👍 over your head for your area (4 per 4 s).
- **Sounds:** small synthesized blips for chat, emotes, doors and arrivals. **M** mutes, and the choice is remembered.
- **Day and night:** the plaza follows São Paulo's clock (warm at dawn and dusk, blue at night with the lamps lit and fireflies over the grass). Water twinkles by day. Rooms are always lit. `?hour=21` previews a time.
- **Typing:** while someone has text in the chat box, the others in their room see a `...` bubble over them.
- **Sharing:** the page has Open Graph tags and a preview image (`apps/world/public/og.png`), so links pasted in chat apps get a card. It stays noindex.

## Run it locally

```bash
pnpm install
pnpm dev:server   # game server on :2567 (battle rooms, and the world on /world)
pnpm dev:world    # world client on http://localhost:5180
```

Open the client in two browser windows (one normal, one private) to see two people. Without the server the world still opens in offline mode: you walk alone and the status box offers to reconnect.

In dev, `/orla/*` is proxied to Orla's live site, so the extras gallery is the real one: **creating an extra with "Mostrar na galeria" ticked adds it to Orla's real gallery.** Untick it while testing.

## How it fits together

| Part | Where | What |
| --- | --- | --- |
| Maps, collision, protocol | `packages/world` | ASCII maps, doors, spawn points, look and chat validation, the `{ t, d }` messages. Shared by client and server, tested with Vitest. |
| World | `apps/server/src/world/World.ts` | Runs inside the game server, on the `/world` WebSocket path. Clients move themselves; the world checks speed, walls and doors, cleans and rate-limits chat, and keeps chat history per area. |
| Table tennis | `packages/world/src/pong.ts`, `apps/world/src/pong` | `PongTable` has the rules and the robot. The server runs it; offline (or on a server without the table) the client runs its own. Each hit is one `table` message describing the ball's whole flight, so it stays smooth on a slow connection; `pads` messages carry the rackets. |
| Client | `apps/world` | Vite + Phaser. Picker and builder (DOM), world scene, HUD. Remote players are drawn 150 ms in the past and interpolated. |

**Seats.** Each browser keeps a random device id. If its connection drops, its seat stays in the world for 20 s, and rejoining from the same browser (a reconnect, a refresh, a second tab) takes that seat back, in the same room and spot. Each crew member can be online only once.

### Edit the maps

Every area is an ASCII grid in `packages/world/src/maps.ts`, with a legend at the top of the file. Change a row, keep every row the same length, and run `pnpm test`: the tests check that each map is closed, that every door, game and mirror can be reached, and that each room's entrance is clear.

### Add a game room

1. Add a building letter and a door `d` below it on the plaza, plus a new area with an exit `e` and some `G` tiles.
2. Add the area to `AreaId`, `AREAS` and `BUILDINGS`, and the game to `GameId` and `GAMES` in `apps/world/src/config.ts`. A room without a game (like the church) just leaves `game` out; an `intro` line greets whoever walks in.
3. Draw the façade and the game machine in `apps/world/src/gfx/worldArt.ts`, and add any new object letters to `OBJECT_TILES` in `WorldScene.ts`.

### The ball

Tunables (kick and dribble speed, friction, bounce, kick reach, the pause after a goal) are in `BALL` in `packages/world/src/maps.ts`. The ball bounces off everything solid except the nets (`Y`), and the court's gate (`N`) lets players through but not the ball. The server steps it on every loop and sends it to the plaza 10 times a second while it rolls; clients draw it 150 ms in the past, like the players.

## Deploy

The world needs nothing new on the server side: it is part of the game server (`fly.toml`, `render.yaml`, `Dockerfile`; see the README). The world client is one more static Netlify site, served at `games.rapha-marques.com/world/` like the other games.

1. **Server.** Deploy the game server as in the README. In `ALLOWED_ORIGINS`, list every page that may connect: the battle site, the world site and the hub, for example `https://<battle-site>.netlify.app,https://<world-site>.netlify.app,https://games.rapha-marques.com`. With `fly.toml` the machine stops when nobody is connected; the first visitor waits a few seconds while it starts, and the client shows "Conectando…".
2. **World site.** Netlify → Add new site → Import from Git → this repository, with **Base directory** `apps/world` (the rest comes from `apps/world/netlify.toml`). Environment variables: `VITE_SERVER_URL = wss://<your-fly-app>.fly.dev`, the same as the battle client. The arena's cabinets open `games.rapha-marques.com/visconde-battle/`; set `VITE_BATTLE_URL` to point them elsewhere.
3. **Hub.** In `~/personal/games/netlify.toml`, next to Orla's and Traffic Lights' blocks, add the block below and deploy the hub. Behind the hub the world reaches Orla's avatar gallery through the hub's own `/orla/*` proxy, so Orla needs no CORS change. Consider a "Praça do Visconde" card on `site/index.html`, or making the world the hub's front door.

```toml
[[edge_functions]]
  path = "/world"
  function = "add-slash"

[[redirects]]
  from = "/world/*"
  to = "https://<world-site>.netlify.app/:splat"
  status = 200
  force = true
```

### Privacy

As with the game, the crew are real friends: the world is `noindex` and meant to be shared by link. Anyone with the link can join and chat; there are no accounts.
