/// <reference lib="dom" />
import { expect, test, type Page } from "@playwright/test";

type Win = { vbConnection: () => { code: string | null; status: string }; game: { scene: { getScenes: (active: boolean) => { scene: { key: string } }[] } } };

const activeScene = (page: Page) =>
  page.evaluate(() => (window as unknown as Win).game.scene.getScenes(true).map((s) => s.scene.key).join(","));

async function waitScene(page: Page, key: string) {
  await expect.poll(() => activeScene(page), { timeout: 30_000 }).toContain(key);
}

async function press(page: Page, key: string, ms = 60) {
  await page.keyboard.down(key);
  await page.waitForTimeout(ms);
  await page.keyboard.up(key);
  await page.waitForTimeout(80);
}

test("two browsers join one room by code and play", async ({ browser }) => {
  const host = await (await browser.newContext()).newPage();
  const guest = await (await browser.newContext()).newPage();

  await host.goto("./?scene=Online");
  await waitScene(host, "Online");
  await press(host, "Enter"); // CRIAR SALA
  await waitScene(host, "Lobby");
  const code = await host.evaluate(() => (window as unknown as Win).vbConnection().code);
  expect(code).toMatch(/^[A-Z]{4}$/);

  await guest.goto(`./?room=${code}`);
  await waitScene(guest, "Lobby");

  // Both confirm their default character twice: pick (already theirs) toggles ready.
  await press(host, "Enter");
  await press(guest, "Enter");
  // Host goes down to the menu and selects COMEÇAR.
  await press(host, "ArrowDown");
  await press(host, "ArrowDown");
  for (let i = 0; i < 4; i++) await press(host, "ArrowDown");
  await press(host, "Enter");

  await waitScene(host, "OnlineMatch");
  await waitScene(guest, "OnlineMatch");

  const myPos = (page: Page) =>
    page.evaluate(() => {
      const sc = (window as unknown as { game: { scene: { getScene: (k: string) => { predictor: { player: { x: number; y: number } | null } } } } }).game.scene.getScene("OnlineMatch");
      return sc.predictor.player;
    });
  // Wait for the countdown, then walk.
  await host.waitForTimeout(3500);
  const before = await myPos(host);
  await host.keyboard.down("ArrowRight");
  await host.keyboard.down("ArrowDown");
  await host.waitForTimeout(800);
  await host.keyboard.up("ArrowRight");
  await host.keyboard.up("ArrowDown");
  await host.waitForTimeout(500);
  const after = await myPos(host);
  expect(before).not.toBeNull();
  expect(after).not.toEqual(before);

  // The guest sees the host's character at the same place the host does.
  const seen = await guest.evaluate(() => {
    const sc = (window as unknown as { game: { scene: { getScene: (k: string) => { interp: { latest: { players: { id: number; x: number; y: number }[] } } } } } }).game.scene.getScene("OnlineMatch");
    return sc.interp.latest.players[0];
  });
  expect(Math.abs(seen!.x - after!.x) + Math.abs(seen!.y - after!.y)).toBeLessThan(24 * 16);
});
