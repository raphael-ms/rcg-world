# Visconde Battle: Claude Code handover plan

Dec 20, 2026 · @Raphael Marques

## Goal

Build **Visconde Battle**, an arena bomber game in the spirit of Super Bomberman 3 (SNES). It stars 9 characters based on a group of friends from Visconde de Araújo, their neighbourhood in Macaé, and every arena is a local landmark. The first target is the browser, with online play from the start: friends join a room by code from their own computers. Standard matches take up to 5 players, as in the original; an 8-player battle is a separate mode on larger arenas. CPU bots fill empty slots, and a match is best of 3 rounds.

How to use this brief with Claude Code:

1. Create an empty repo and copy `visconde_battle_sprites.zip` into `assets/raw/`.
2. Paste this document into the repo as `docs/HANDOVER.md` and point Claude Code at it: *“Read docs/HANDOVER.md and build milestone 1. Stop at the end of each milestone so I can play it.”*
3. Work milestone by milestone. Each one ends with something playable and a short checklist to verify.

The character sprites already exist. Everything else (arena tiles and landmarks, explosions, power-ups, UI, sound) is new and must be original.

## Tech stack and project layout

Use one TypeScript monorepo with three parts. The browser client uses Vite and Phaser 3. A Node game server runs matches online. The game rules live in a shared package with no Phaser or Node imports, so client and server run exactly the same code and Vitest can test it.

| Concern | Choice |
| --- | --- |
| Language and repo | TypeScript strict, pnpm workspaces |
| Client | Vite + Phaser 3 (WebGL, pixel art mode, `roundPixels: true`) |
| Server | Node + Colyseus (rooms, matchmaking by code, WebSocket transport) |
| Shared rules | `packages/sim`, plain TypeScript, deterministic |
| Tests | Vitest for the simulation and server rooms; Playwright smoke test that joins two browsers to one room |
| Hosting | Client as a static site (Vercel, Netlify or Cloudflare Pages); server on Fly.io or Render, one region close to Brazil |
| Target | Desktop browsers, 16:9 window, integer scaling |

```
visconde-battle/
  assets/raw/              # the sprites zip, unpacked by a script
  packages/sim/            # pure rules: grid, players, bombs, blasts, items, rng, arenas
  apps/client/             # Phaser scenes, sprites, HUD, input, audio, net client
  apps/server/             # Colyseus rooms running packages/sim
  packages/ai/             # CPU bots, reading sim state only (used by server and offline client)
  packages/data/           # characters.ts, arenas.ts, balance.ts
  scripts/build-atlas.ts   # zip → Phaser atlas JSON
  docs/HANDOVER.md
```

## Sprite assets

Every character frame is 24×32 px on a transparent background, with a dark outline. Each animation has 4 frames in a row, played at about 8 fps. Render at an integer scale (3× on a 1080p screen) with nearest-neighbour filtering.

Files in `visconde_battle_sprites.zip`:

| File | Size | Contents |
| --- | --- | --- |
| `visconde_battle_atlas.png` | 864×224 | All 9 characters side by side, 96 px wide each |
| `sheets/<id>_sheet.png` | 96×224 | One character (also `_4x` previews) |
| `visconde_battle_avatars.png` | 576×32 | Avatars, 64 px wide each: normal, then defeated |
| `avatars/<id>_avatar.png` | 64×32 | One character’s two 32×32 avatars |
| `bomba.png` | 12×12 | Bomb held during the plant animation; reference for the bomb tile |
| `spritesheet.json` |  | Frame size, row order, characters and team colours |

Frame position in the atlas: `x = charIndex × 96 + frame × 24`, `y = row × 32`.

| Row | Animation | Frames | Loop |
| --- | --- | --- | --- |
| 0 | `walk_down` | stand, step A, stand, step B | yes |
| 1 | `walk_up` | same pattern | yes |
| 2 | `walk_left` | same pattern | yes |
| 3 | `walk_right` | same pattern | yes |
| 4 | `bomb` | stand, crouch, crouch holding bomb, stand | no |
| 5 | `victory` | arms up, jump, arms up, jump | yes |
| 6 | `defeat` | shock, white flash, squashed, charred | no, hold the last frame |

Idle = frame 0 of the current facing row. The feet sit at the bottom 2 px of the frame. Anchor each sprite at bottom-centre on its tile, so the head overlaps the tile above, as in the SNES games.

| Index | id | Name | Nickname | Team colour |
| --- | --- | --- | --- | --- |
| 0 | `calebe` | Calebe | Crad | `#e5483e` red |
| 1 | `rodrigo` | Rodrigo | Digowns | `#f2c230` yellow |
| 2 | `beto` | Beto | Ryuzaki | `#36c6e0` cyan |
| 3 | `marcus` | Marcus | SukraN | `#4ccb5a` green |
| 4 | `almerindo` | Almerindo | KhyonN | `#f08a2c` orange |
| 5 | `raphael` | Raphael | Strancewise | `#a160e8` purple |
| 6 | `arthur` | Arthur | Zarken e Bufallo Animal | `#ff6fae` pink |
| 7 | `guilherme` | Guilherme | Peppahype | `#b6e33a` lime |
| 8 | `hadam` | Hadam | Herzog | `#3b6cf0` blue |

The team colour is already painted on each character’s shoes. Use it for the HUD panel, name tags and the results screen. Each player in a room picks a different character, first come first served; with 9 characters and at most 8 players, there is always one free.

## Game rules

The last player standing wins the round, and the first to 2 round wins takes the match. Put every number below in `src/data/balance.ts` so it can be tuned without touching code.

**Arena**

- Tiles are 24×24 px. Each arena has a solid border, and hard blocks on every inner cell where both x and y are even (the classic pillar pattern), plus that arena’s own landmark pieces.
- **Standard size, 2 to 5 players:** 15×13 tiles. Spawns in the 4 corners and the centre, as in Super Bomberman 3. Logical resolution 384×336 (arena plus a 24 px HUD strip).
- **8-player battle mode:** 21×13 tiles, spawns in the 4 corners and the middle of each edge. Logical resolution 528×336. Every arena ships both layouts.
- Soft blocks fill about 70% of the remaining cells, placed by a seeded RNG. The 3 cells in an L at each spawn point stay empty.
- Scale the view by the largest integer that fits the window.

**Players**

- Standard matches take 2 to 5 players; the 8-player mode takes up to 8. Any mix of online humans, local humans sharing a keyboard, and bots.
- Movement is continuous but locked to grid lanes. If the player pushes into a wall while slightly off a lane, slide them toward the nearest open lane (corner assist).
- Start speed 1.5 px per tick at 60 ticks per second. Each Speed Up adds 0.25, up to 8 pickups.
- A player can walk off a bomb they have just placed, but cannot walk back onto it.

**Bombs and blasts**

- Start with 1 bomb and blast range 2 tiles. The fuse is 2.5 s.
- A blast spreads in 4 directions until it hits a hard block, or destroys the first soft block in its way and stops there. It lasts 0.5 s.
- A blast that reaches another bomb sets it off at once (chain reaction).
- Any player touching a blast tile dies: play the `defeat` animation, then remove them.

**Power-ups** (dropped from about 30% of destroyed soft blocks; a blast destroys a power-up lying on the floor)

| Item | Effect |
| --- | --- |
| Bomb Up | +1 bomb at a time, max 8 |
| Fire Up | +1 blast range, max 8 |
| Speed Up | +0.25 speed, max 8 pickups |
| Full Fire | blast range to max (rare) |
| Kick | walking into a bomb kicks it until it hits something |
| Glove | throw a bomb 3 tiles over obstacles (action button while standing on it) |
| Curse | random bad effect for 10 s: slow, tiny blast, or bombs dropped nonstop |

**Round flow**

1. 3-second countdown, then play.
2. Round timer 3:00. At 1:00 left, sudden death begins: hard blocks drop in a spiral from the outside in, one every 0.25 s, killing anyone underneath.
3. Last player alive wins: play `victory`, show the results screen with the avatars (defeated avatar for the losers). If the last players die in the same tick, the round is a draw.

**Controls**

Online, every player uses their own computer with the P1 keys or a gamepad. Local players on one keyboard use the rows below.

| Player | Move | Bomb | Action (stop kick, glove) |
| --- | --- | --- | --- |
| P1 (and every online player) | WASD or arrow keys | Space | Shift |
| Local P2 | Arrow keys | Enter | Right Shift |
| Local P3, P4 | Gamepad D-pad or left stick | A | B |

## Arenas of Visconde

All six arenas are landmarks of Visconde de Araújo, Macaé. Each has its own floor, hard blocks, soft blocks and one gimmick. The room host picks an arena or Random. The gimmicks below are starting ideas; the look of each place comes from photos the group will send.

| Arena | Hard blocks | Soft blocks | Gimmick |
| --- | --- | --- | --- |
| Colégio Castelo | school walls, pillars, lockers | desks and chairs | none: the starter arena that teaches the basics |
| Quadra da Praça do Visconde | goalposts, court benches | sports bags, cones | a ball rolls across the court every 20 s and pushes any bomb it hits |
| Colégio Visconde | classroom walls | desks, stacks of books | corridor doors open and close every 10 s, changing the paths |
| Praça do Rodo | trees, benches, lamp posts | bushes, plant pots | two bus stops on opposite sides work as warp tiles |
| Carol e Ju | shelves, the counter, fridges | crates and boxes of produce | shopping carts roll down the aisles and push players and bombs |
| Estacionamento do Extra | parked cars, concrete kerbs | trolleys, traffic cones | a car drives down one lane every 25 s; touching it knocks the player back a tile |

In the 8-player mode, the same themes are stretched to 21×13 with a second copy of the gimmick where it fits.

## Architecture

The simulation is the single source of truth. Each tick it takes one command per player, advances the world, and emits events. Phaser only draws the state and plays sounds for the events.

*Diagram: The simulation owns the rules; everything else feeds it or draws it (scene flow and match architecture)*

**Simulation (`src/sim`)**

- `step(state, commands): { state, events }`, fixed at 60 ticks per second, with an accumulator in the Phaser update loop.
- State is plain data: grid cells, players (tile position, sub-tile offset, facing, stats, alive), bombs, blasts, items, timer, RNG seed.
- A command is `{ dx, dy, bomb, action }` per player. Keyboard, gamepad and bots all produce the same shape.
- Events: `bombPlaced`, `exploded`, `blockDestroyed`, `itemSpawned`, `itemPicked`, `playerDied`, `roundOver`. The renderer and audio listen to these.
- Same seed and same commands must give the same result. That is what makes replays, tests and later online play possible.

**Rendering (`src/game`)**

- Scenes: Boot (load the atlas), Title, Character select (avatars in a grid, team colour frame, ready-up per player), Match, Results.
- Sort sprites by their foot y so heads overlap correctly. Draw bombs and items under players, blasts over them.
- Choose the animation from the player’s facing and movement; play `bomb` on `bombPlaced`, `defeat` on `playerDied`, `victory` on `roundOver`.

**CPU bots (`src/ai`)**

- Each tick, build a danger map: every tile a pending blast will reach, with the time until it does.
- If standing in danger, walk the shortest safe path (BFS) out.
- Otherwise head for a power-up or a soft block next to an opponent, and place a bomb only if a safe escape path exists afterwards.
- Three difficulty levels change reaction delay and how often the bot misjudges.

**Online play (`apps/server`)**

- The server is the authority. Each Colyseus room runs `packages/sim` at 60 ticks per second; clients send only their command and tick number.
- The server sends state to clients 20 times a second (Colyseus schema deltas) plus the sim events, so clients can play sounds and animations.
- Each client predicts its own movement and corrects it when the server state arrives. Other players are drawn about 100 ms in the past and interpolated, so they move smoothly.
- Rooms have a 4-letter code. The host picks the mode (standard or 8-player), arena, rounds and bot difficulty; everyone picks a character in the lobby, then readies up.
- Bots run on the server and fill empty slots. A player who drops has 30 s to rejoin before a bot takes over their character.
- No accounts in v1: a player’s name is their character. The server ignores impossible commands.
- Host the server in São Paulo (Fly.io region `gru`) to keep ping low for players in Macaé. The game should stay playable up to about 150 ms.
- Offline mode runs the same sim in the browser for local players and bots, with no server.

## Assets still to create, and IP rules

Only the characters exist. Claude Code should make simple placeholder art for everything else, in the same style: 16-bit palette, dark outline, 24×24 tiles, generated by script (PIL or canvas) so it can be redrawn later.

- [ ] One tile set per arena (6): floor, border, hard blocks, soft blocks, soft block breaking (4 frames), and the gimmick objects (ball, doors, bus stops, carts, car)
- [ ] Bomb on the floor, pulsing (3 frames), and kicked or thrown
- [ ] Blast: centre, arm and end pieces in 4 directions, 4 frames each
- [ ] Power-up icons for the 7 items, with a 2-frame blink
- [ ] Sudden-death falling block and its shadow
- [ ] HUD for up to 8 players: avatar, alive or dead, round wins, round timer
- [ ] Title screen with the “Visconde Battle” logo; lobby with room code, character select and ready state; results screen
- [ ] Pixel font with an open licence (for example Press Start 2P, OFL)
- [ ] Sound effects (place, fuse, explosion, pickup, death, countdown) made with jsfxr or similar, plus one chiptune track per arena

IP rules, which apply to every asset and string:

- Everything is original. No sprites, tiles, music, sound effects, fonts or logos ripped or traced from Bomberman or any other game.
- Do not use the name “Bomberman” or Konami or Hudson trademarks anywhere in the game, code or store pages. “In the spirit of Super Bomberman 3” is only a design reference in this brief.
- Draw the landmarks in the game’s own style. Use place names as text, but do not copy real logos, such as the Extra supermarket logo.
- The characters are real friends: keep their names and likenesses in a private build, shared by link, unless each of them agrees to a public release.

## Milestones

There are seven milestones, each ending in something playable. Claude Code stops after each one, runs the tests and lists what to check by hand.

1. **Scaffold and sprites.** pnpm monorepo with client, server, sim, ai and data packages; `scripts/build-atlas.ts` turns the zip into a Phaser atlas with named animations; a debug scene shows all 9 characters playing all 7 animations.
   - Done when: `pnpm dev` shows the gallery at integer scale with crisp pixels, and the frames match the Animations board.
2. **Walk the arena.** Sim grid, standard arena from a seed, one player moving with lane locking and corner assist, depth sorting.
   - Done when: P1 walks every open lane, cannot pass blocks and slides round corners; unit tests cover collision and corner assist.
3. **Bombs and a full round, offline.** Bombs, blasts, chains, deaths, power-ups, countdown, timer, sudden death, best of 3, results screen, two local players.
   - Done when: tests cover blast range, blocking, chains and walking off your own bomb; a seeded replay gives the same winner every run.
4. **Online rooms.** Colyseus server running the sim, room codes, lobby with character select, client prediction and interpolation, reconnect.
   - Done when: 5 browsers on different networks finish a match with no desyncs, and moving feels instant at 100 ms of simulated lag.
5. **CPU bots.** Danger map, escape and attack behaviour, 3 difficulties, bots filling empty slots online and offline.
   - Done when: 1 human versus 4 Normal bots is a fair fight, and Hard bots almost never blow themselves up.
6. **Visconde arenas and 8-player mode.** All 6 arenas with tile sets and gimmicks, the 21×13 layouts, 8-player rooms.
   - Done when: every arena plays in both sizes, and an 8-player online match holds 60 fps on a mid-range laptop.
7. **Polish and deploy.** Title screen, sounds and music, screen shake, pause and options, key rebinding, deploy client and server.
   - Done when: the group can open one link, create a room and play start to finish with nothing but a browser.

Later, outside v1: accounts and match history, ranked play, extra power-ups, a desktop build.

## Open questions

Decided: browser first, online play in v1, standard arenas for up to 5 players, an 8-player battle mode. Still open:

- Photos or descriptions of the 6 landmarks, so each tile set looks like the real place.
- Are the arena gimmicks right, or does each place have its own inside joke to use instead?
- Who hosts and pays for the server (a small Fly.io machine costs a few dollars a month)?
