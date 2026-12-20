/** Dev helper: open a page, hold keys, print a JS expression, optionally screenshot after. Usage: tsx scripts/probe.ts <url> <expr> [keys] [out.png] [waitMs] */
import { chromium } from "@playwright/test";

const [url = "", expr = "1", keys = "", out = "", after = "0"] = process.argv.slice(2);
const browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader"] });
const page = await browser.newPage();
page.on("pageerror", (e) => console.log("pageerror", String(e)));
await page.goto(url);
await page.waitForTimeout(1500);
for (const spec of keys.split(",").filter(Boolean)) {
  const [code, ms] = spec.split(":");
  if (code === "wait") { await page.waitForTimeout(Number(ms)); continue; }
  await page.keyboard.down(code!);
  await page.waitForTimeout(Number(ms ?? 100));
  await page.keyboard.up(code!);
  await page.waitForTimeout(60);
}
console.log(JSON.stringify(await page.evaluate(expr), null, 1));
if (out) {
  await page.waitForTimeout(Number(after));
  await page.screenshot({ path: out });
}
await browser.close();
