// Screenshots a route at desktop and phone widths, so a layout can be
// looked at rather than reasoned about.
//
//   node scripts/shot.mjs <outDir> [route] [url]
import { chromium } from "playwright-core";

const OUT = process.argv[2];
const ROUTE = process.argv[3] ?? "/";
const BASE = process.argv[4] ?? "http://localhost:8080";

const browser = await chromium.launch();
for (const [width, height, name] of [[1440, 900, "desktop"], [375, 812, "mobile"]]) {
  const page = await browser.newPage({ viewport: { width, height } });
  await page.goto(BASE + ROUTE, { waitUntil: "networkidle" });
  await page.screenshot({ path: `${OUT}/shot-${name}.png`, fullPage: true });
  await page.close();
}
await browser.close();
console.log("written to " + OUT);
