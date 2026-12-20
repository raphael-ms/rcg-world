/** Copies the character atlas built by scripts/build-atlas.ts into this app's public folder. */
import { copyFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const from = join(here, "../../client/public/assets/gen");
const to = join(here, "../public/assets/gen");
mkdirSync(to, { recursive: true });
for (const f of ["characters.png", "characters.json", "characters.anims.json", "avatars.png", "avatars.json"]) copyFileSync(join(from, f), join(to, f));
console.log(`world: atlas copied -> ${to}`);
