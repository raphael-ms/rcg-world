/** Dev helper: screenshot a running client page. Usage: tsx scripts/shot.ts <url> <out.png> [waitMs] [w] [h] */
import { chromium } from "@playwright/test";

const [url = "http://localhost:5173", out = "shot.png", wait = "1500", w = "1280", h = "1000"] = process.argv.slice(2);
const browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader"] });
const page = await browser.newPage({ viewport: { width: Number(w), height: Number(h) } });
const errors: string[] = [];
page.on("pageerror", (e) => errors.push(String(e)));
page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
await page.goto(url);
await page.waitForTimeout(Number(wait));
await page.screenshot({ path: out });
if (errors.length) console.log("page errors:\n" + errors.join("\n"));
await browser.close();
