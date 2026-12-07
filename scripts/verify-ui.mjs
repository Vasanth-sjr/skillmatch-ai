// Checks the running dev server for the things the design brief says to
// verify rather than assume: horizontal overflow at every breakpoint,
// which fonts actually loaded, and console errors.
//
// Run the dev server first, then: node scripts/verify-ui.mjs [url]
//
// Overflow is the one worth running every time. It is invisible on a
// desktop monitor and ruins every phone, and it is almost always a
// single element missing min-w-0 inside a flex row.

import { chromium } from "playwright-core";

const BASE = process.argv[2] ?? "http://localhost:8080";
const WIDTHS = [375, 768, 1024, 1280, 1440];
const ROUTES = ["/", "/login", "/register"];

const browser = await chromium.launch();
const page = await browser.newPage();

const errors = [];
page.on("console", m => { if (m.type() === "error") errors.push(m.text()); });
page.on("pageerror", e => errors.push(String(e)));

let failures = 0;

for (const route of ROUTES) {
  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(BASE + route, { waitUntil: "networkidle" });

    const overflow = await page.evaluate(() =>
      document.documentElement.scrollWidth - window.innerWidth);

    if (overflow > 0) {
      failures++;
      // Name the culprits rather than just reporting the symptom.
      const culprits = await page.evaluate(() =>
        [...document.querySelectorAll("*")]
          .filter(el => el.getBoundingClientRect().right > window.innerWidth)
          .slice(0, 5)
          .map(el => `${el.tagName.toLowerCase()}.${[...el.classList].slice(0, 3).join(".")}`));
      console.log(`FAIL ${route} @${width}px overflows by ${overflow}px`);
      culprits.forEach(c => console.log(`       ${c}`));
    } else {
      console.log(`ok   ${route} @${width}px`);
    }
  }
}

const fonts = await page.evaluate(() => ({
  plexLoaded: document.fonts.check('16px "IBM Plex Sans"'),
  body: getComputedStyle(document.body).fontFamily,
}));

console.log("\nfonts:", JSON.stringify(fonts, null, 2));
if (!fonts.plexLoaded) { console.log("FAIL IBM Plex Sans did not load"); failures++; }
if (/serif|Times|Georgia/i.test(fonts.body) && !/sans-serif/.test(fonts.body)) {
  console.log("FAIL body resolved to a serif"); failures++;
}

console.log("console errors:", errors.length ? errors.slice(0, 10) : "none");
if (errors.length) failures++;

await browser.close();
console.log(failures ? `\n${failures} check(s) failed` : "\nall checks passed");
process.exit(failures ? 1 : 0);
