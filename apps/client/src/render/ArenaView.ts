import Phaser from "phaser";
import { BALANCE, FX, ITEM_KINDS, TILE, TILESET, characterById } from "@vb/data";
import { HARD, SOFT, type GameState, type Player, type SimEvent } from "@vb/sim";
import { arenaOrigin, viewFor } from "./layout.ts";
import { speechBubble } from "./SpeechBubble.ts";

const SUB = BALANCE.subPixels;
const DEPTH = { tile: 0, item: 10, bomb: 20, shadow: 25, actor: 100, blast: 1000, falling: 1100, tag: 1200 };

interface PlayerSprite {
  sprite: Phaser.GameObjects.Sprite;
  tag: Phaser.GameObjects.Triangle;
  oneShot: boolean;
  dead: boolean;
  won: boolean;
  spinning: boolean;
}

/** Draws a GameState. Holds no game rules: everything comes from the state and its events. */
export class ArenaView {
  readonly container: Phaser.GameObjects.Container;
  private tiles: Phaser.GameObjects.Image[] = [];
  private players = new Map<number, PlayerSprite>();
  private bombs = new Map<number, Phaser.GameObjects.Image>();
  private items = new Map<number, Phaser.GameObjects.Image>();
  private gimmicks = new Map<number, Phaser.GameObjects.Image>();
  private blastPool: Phaser.GameObjects.Image[] = [];
  private dropped = new Set<number>();
  private landing = new Set<number>();
  private origin: { x: number; y: number };
  private tileKey: string;
  private width = 0;

  constructor(private scene: Phaser.Scene, state: GameState) {
    this.origin = arenaOrigin(state.config.mode, state.width);
    this.container = scene.add.container(this.origin.x, this.origin.y);
    this.tileKey = `tiles-${state.config.arena}`;
    this.rebuild(state);
  }

  /** Recreate the tile layer for a new round or arena. */
  rebuild(state: GameState): void {
    for (const t of this.tiles) t.destroy();
    for (const m of [this.players, this.bombs, this.items, this.gimmicks] as Map<number, { destroy?: () => void }>[]) {
      for (const v of m.values()) {
        if ("sprite" in (v as object)) {
          (v as unknown as PlayerSprite).sprite.destroy();
          (v as unknown as PlayerSprite).tag.destroy();
        } else v.destroy?.();
      }
      m.clear();
    }
    this.tiles = [];
    this.dropped.clear();
    this.landing.clear();
    this.width = state.width;
    this.tileKey = `tiles-${state.config.arena}`;
    for (let y = 0; y < state.height; y++)
      for (let x = 0; x < state.width; x++) {
        const img = this.scene.add.image(x * TILE, y * TILE, this.tileKey, 0).setOrigin(0).setDepth(DEPTH.tile);
        this.container.add(img);
        this.tiles.push(img);
      }
  }

  private tileFrame(state: GameState, x: number, y: number): { key: string; frame: number } {
    const i = y * state.width + x;
    const cell = state.cells[i];
    if (cell === HARD) {
      if (this.dropped.has(i)) return { key: "fx", frame: FX.fallingBlock };
      const border = x === 0 || y === 0 || x === state.width - 1 || y === state.height - 1;
      return { key: this.tileKey, frame: border ? TILESET.border : TILESET.hard };
    }
    if (cell === SOFT) return { key: this.tileKey, frame: TILESET.soft };
    const brk = state.breaking.find((b) => b.tx === x && b.ty === y);
    if (brk) {
      const f = Math.min(3, Math.floor((1 - brk.ticks / BALANCE.blastTicks) * 4));
      return { key: this.tileKey, frame: TILESET.softBreaking[f]! };
    }
    return { key: this.tileKey, frame: (x + y) % 2 ? TILESET.floorAlt : TILESET.floor };
  }

  /** One-shot reactions to simulation events. */
  onEvents(state: GameState, events: SimEvent[]): void {
    for (const e of events) {
      switch (e.type) {
        case "bombPlaced": {
          const ps = this.players.get(e.player);
          if (ps && !ps.dead) {
            ps.oneShot = true;
            ps.sprite.play(`${this.characterOf(state, e.player)}/bomb`);
            ps.sprite.once(Phaser.Animations.Events.ANIMATION_COMPLETE, () => (ps.oneShot = false));
          }
          break;
        }
        case "blockDropped":
          this.dropBlock(e.tx, e.ty);
          break;
        case "roundStart":
          this.rebuild(state);
          break;
        case "roundOver":
          if (e.winner > 0) this.cheer(state, e.winner);
          break;
        default:
          break;
      }
    }
  }

  /** The winner says one of their catchphrases; Guilherme also spins ("tá rotacionando"). */
  private cheer(state: GameState, id: number): void {
    const p = state.players.find((pl) => pl.id === id);
    const ps = this.players.get(id);
    if (!p || !ps) return;
    const phrases = characterById(p.character).catchphrases;
    if (phrases.length) {
      const phrase = phrases[(state.round + state.tick) % phrases.length]!;
      const view = viewFor(state.config.mode);
      // Drawn in screen space above the HUD, so it is never hidden behind it.
      const sx = this.origin.x + ps.sprite.x;
      const headY = this.origin.y + ps.sprite.y - 32;
      const below = headY < 70;
      const bubble = speechBubble(this.scene, sx, below ? this.origin.y + ps.sprite.y : headY, phrase, {
        below,
        minX: 2,
        maxX: view.width - 2,
      }).setDepth(2500);
      this.scene.time.delayedCall((BALANCE.roundOverTicks / BALANCE.tickRate) * 1000 - 200, () => bubble.destroy());
    }
    if (p.character === "guilherme") {
      // Spin around the middle of the body, not the feet.
      const half = ps.sprite.height / 2;
      ps.sprite.setOrigin(0.5, 0.5).setY(ps.sprite.y - half);
      ps.spinning = true;
      this.scene.tweens.add({
        targets: ps.sprite,
        angle: 360 * 4,
        duration: 2400,
        ease: "Sine.easeInOut",
        onComplete: () => {
          ps.sprite.setAngle(0).setOrigin(0.5, 1);
          ps.spinning = false;
        },
      });
    }
  }

  private dropBlock(tx: number, ty: number): void {
    const i = ty * this.width + tx;
    this.dropped.add(i);
    this.landing.add(i);
    const shadow = this.scene.add.image(tx * TILE, ty * TILE, "fx", FX.fallingShadow).setOrigin(0).setDepth(DEPTH.shadow);
    const block = this.scene.add.image(tx * TILE, ty * TILE - 60, "fx", FX.fallingBlock).setOrigin(0).setDepth(DEPTH.falling);
    this.container.add([shadow, block]);
    this.scene.tweens.add({
      targets: block,
      y: ty * TILE,
      duration: 180,
      ease: "Quad.easeIn",
      onComplete: () => {
        block.destroy();
        shadow.destroy();
        this.landing.delete(i);
      },
    });
  }

  private characterOf(state: GameState, id: number): string {
    return state.players.find((p) => p.id === id)?.character ?? "calebe";
  }

  /** Bring every sprite in line with the state. Call once per rendered frame. */
  sync(state: GameState, override?: (p: Player) => { x: number; y: number } | null): void {
    for (let y = 0; y < state.height; y++)
      for (let x = 0; x < state.width; x++) {
        const i = y * state.width + x;
        const img = this.tiles[i];
        if (!img) continue;
        const { key, frame } = this.landing.has(i) ? { key: this.tileKey, frame: TILESET.floor } : this.tileFrame(state, x, y);
        if (img.texture.key !== key || img.frame.name !== String(frame)) img.setTexture(key, frame);
      }
    this.syncItems(state);
    this.syncBombs(state);
    this.syncBlasts(state);
    this.syncGimmicks(state);
    this.syncPlayers(state, override);
    // Containers draw children in list order, so keep the list sorted by depth.
    this.container.sort("depth");
  }

  private syncItems(state: GameState): void {
    const seen = new Set<number>();
    const blink = Math.floor(state.tick / 15) % 2;
    for (const it of state.items) {
      seen.add(it.id);
      let img = this.items.get(it.id);
      if (!img) {
        img = this.scene.add.image(it.tx * TILE, it.ty * TILE, "fx", 0).setOrigin(0).setDepth(DEPTH.item);
        this.container.add(img);
        this.items.set(it.id, img);
      }
      img.setFrame(FX.itemBase + ITEM_KINDS.indexOf(it.kind) * 2 + blink);
    }
    for (const [id, img] of this.items) if (!seen.has(id)) (img.destroy(), this.items.delete(id));
  }

  private syncBombs(state: GameState): void {
    const seen = new Set<number>();
    for (const b of state.bombs) {
      seen.add(b.id);
      let img = this.bombs.get(b.id);
      if (!img) {
        img = this.scene.add.image(0, 0, "fx", FX.bomb[0]).setOrigin(0.5).setDepth(DEPTH.bomb);
        this.container.add(img);
        this.bombs.set(b.id, img);
      }
      let x = b.x / SUB;
      let y = b.y / SUB;
      let lift = 0;
      if (b.flight) {
        const t = b.flight.t / b.flight.total;
        x = (b.flight.fromX + (b.flight.toX - b.flight.fromX) * t) / SUB;
        y = (b.flight.fromY + (b.flight.toY - b.flight.fromY) * t) / SUB;
        lift = Math.sin(t * Math.PI) * 28;
      }
      img.setPosition(Math.round(x), Math.round(y - lift));
      img.setDepth(b.flight ? DEPTH.falling : DEPTH.bomb);
      const pulse = [0, 1, 2, 1][Math.floor(state.tick / (b.fuse < 40 ? 4 : 10)) % 4]!;
      img.setFrame(FX.bomb[pulse]!);
    }
    for (const [id, img] of this.bombs) if (!seen.has(id)) (img.destroy(), this.bombs.delete(id));
  }

  private syncBlasts(state: GameState): void {
    let n = 0;
    for (const bl of state.blasts) {
      let img = this.blastPool[n];
      if (!img) {
        img = this.scene.add.image(0, 0, "fx", 0).setOrigin(0).setDepth(DEPTH.blast);
        this.container.add(img);
        this.blastPool.push(img);
      }
      const age = 1 - bl.ticks / BALANCE.blastTicks;
      const f = [0, 1, 0, 1, 2, 3][Math.min(5, Math.floor(age * 6))]!;
      img.setVisible(true).setPosition(bl.tx * TILE, bl.ty * TILE).setFrame(FX.blast[bl.part][f]!);
      n++;
    }
    for (let i = n; i < this.blastPool.length; i++) this.blastPool[i]!.setVisible(false);
  }

  private syncGimmicks(state: GameState): void {
    const seen = new Set<number>();
    for (const o of state.gimmick.objects) {
      seen.add(o.id);
      let img = this.gimmicks.get(o.id);
      if (!img) {
        img = this.scene.add.image(0, 0, this.tileKey, TILESET.gimmick[0]).setOrigin(0.5);
        this.container.add(img);
        this.gimmicks.set(o.id, img);
      }
      const tileBound = o.kind === "door" || o.kind === "warp";
      if (tileBound) {
        img.setPosition(o.x * TILE + TILE / 2, o.y * TILE + TILE / 2).setDepth(DEPTH.item - 1);
        const active = o.kind === "door" ? o.data === 1 : state.gimmick.flag > 0 && state.tick % 20 < 10;
        img.setFrame(active ? TILESET.gimmick[1] : TILESET.gimmick[0]);
      } else {
        img.setPosition(Math.round(o.x / SUB), Math.round(o.y / SUB)).setDepth(DEPTH.actor + o.y / SUB);
        img.setFlipX(o.vx < 0);
        if (o.kind === "cart" && o.vy !== 0) img.setAngle(o.vy > 0 ? 90 : -90);
        if (o.kind === "ball") img.setAngle((state.tick * 12 * Math.sign(o.vx || o.vy)) % 360);
      }
    }
    for (const [id, img] of this.gimmicks) if (!seen.has(id)) (img.destroy(), this.gimmicks.delete(id));
  }

  private syncPlayers(state: GameState, override?: (p: Player) => { x: number; y: number } | null): void {
    for (const p of state.players) {
      let ps = this.players.get(p.id);
      const ch = p.character;
      if (!ps) {
        const sprite = this.scene.add.sprite(0, 0, "characters", `${ch}/walk_down/0`).setOrigin(0.5, 1);
        const color = Phaser.Display.Color.HexStringToColor(characterById(ch).color).color;
        const tag = this.scene.add.triangle(0, 0, 0, 0, 6, 0, 3, 4, color).setOrigin(0.5, 1).setDepth(DEPTH.tag);
        tag.setStrokeStyle(1, 0x1a1220);
        this.container.add([sprite, tag]);
        ps = { sprite, tag, oneShot: false, dead: false, won: false, spinning: false };
        this.players.set(p.id, ps);
      }
      const pos = override?.(p) ?? { x: p.x, y: p.y };
      const px = Math.round(pos.x / SUB);
      const footY = Math.round(pos.y / SUB) + TILE / 2 - 1;
      ps.sprite.setPosition(px, ps.spinning ? footY - ps.sprite.height / 2 : footY).setDepth(DEPTH.actor + footY);
      ps.tag.setPosition(px, footY - 32).setVisible(p.alive && state.phase !== "roundOver");

      if (!p.alive) {
        if (!ps.dead) {
          ps.dead = true;
          ps.sprite.play(`${ch}/defeat`);
          this.scene.tweens.add({ targets: ps.sprite, alpha: 0, delay: 1100, duration: 400 });
        }
        continue;
      }
      if (ps.dead) {
        ps.dead = false;
        ps.sprite.setAlpha(1);
      }
      const isWinner = (state.phase === "roundOver" || state.phase === "matchOver") && state.roundWinner === p.id;
      if (isWinner) {
        if (!ps.won) ps.sprite.play(`${ch}/victory`);
        ps.won = true;
        continue;
      }
      ps.won = false;
      if (ps.oneShot) continue;
      const key = `${ch}/walk_${p.facing}`;
      if (p.moving) {
        if (ps.sprite.anims.currentAnim?.key !== key || !ps.sprite.anims.isPlaying) ps.sprite.play(key);
      } else {
        ps.sprite.anims.stop();
        ps.sprite.setFrame(`${ch}/walk_${p.facing}/0`);
      }
    }
  }

  destroy(): void {
    this.container.destroy();
  }
}

