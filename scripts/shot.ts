/**
 * Dev helper: open a client page, optionally hold keys, then screenshot.
 * Usage: tsx scripts/shot.ts <url> <out.png> [waitMs] [w] [h] [keys]
 *   keys: comma list of Code:ms, held one after another, e.g. "KeyD:500,KeyS:300,Space:50"
 */
import { chromium } from "@playwright/test";

const [url = "http://localhost:5173", out = "shot.png", wait = "1500", w = "1280", h = "1000", keys = ""] = process.argv.slice(2);
const browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader"] });
const page = await browser.newPage({ viewport: { width: Number(w), height: Number(h) } });
const errors: string[] = [];
page.on("pageerror", (e) => errors.push(String(e)));
page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
await page.goto(url);
await page.waitForTimeout(Number(wait));
for (const spec of keys.split(",").filter(Boolean)) {
  const [code, ms] = spec.split(":");
  if (code === "wait") {
    await page.waitForTimeout(Number(ms));
    continue;
  }
  await page.keyboard.down(code!);
  await page.waitForTimeout(Number(ms ?? 100));
  await page.keyboard.up(code!);
  await page.waitForTimeout(60);
}
await page.screenshot({ path: out });
if (errors.length) console.log("page errors:\n" + errors.join("\n"));
await browser.close();
