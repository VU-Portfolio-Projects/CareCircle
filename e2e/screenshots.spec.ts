import { test, type Page } from "@playwright/test";
import { startDemo, switchTo, type Who } from "./helpers";

/*
 * Not a check: renders the key screens at 360px and 1440px, light and dark,
 * into docs/images, for the README and for looking at the design.
 * Run with `npx playwright test --project=screenshots`.
 */
const sizes = [
  { name: "phone", width: 360, height: 780 },
  { name: "desktop", width: 1440, height: 960 },
] as const;
const schemes = ["light", "dark"] as const;

const shots: Array<{ who: Who | null; name: string; path: string; prep?: (p: Page) => Promise<void> }> = [
  { who: null, name: "welcome", path: "/" },
  { who: "Lakshmi", name: "parent-today", path: "/today" },
  { who: "Priya", name: "family-today", path: "/today" },
  { who: "Priya", name: "medicines", path: "/medicines" },
  { who: "Priya", name: "visits", path: "/visits" },
  { who: "Priya", name: "updates", path: "/updates" },
  { who: "Priya", name: "add-medicine", path: "/medicines/new" },
];

for (const size of sizes)
  for (const scheme of schemes)
    test(`${size.name} ${scheme}`, async ({ browser }) => {
      const ctx = await browser.newContext({ viewport: { width: size.width, height: size.height }, colorScheme: scheme, deviceScaleFactor: size.name === "phone" ? 2 : 1, isMobile: size.name === "phone", hasTouch: size.name === "phone" });
      const page = await ctx.newPage();
      let as: Who | null = null;
      for (const s of shots) {
        if (s.who && s.who !== as) {
          if (as) await switchTo(page, s.who);
          else await startDemo(page, s.who);
          as = s.who;
        }
        await page.goto(s.path);
        await page.evaluate(() => document.fonts.ready);
        await page.screenshot({ path: `docs/images/${s.name}-${size.name}-${scheme}.png`, fullPage: size.name === "desktop" || s.name !== "add-medicine" });
      }
      await ctx.close();
    });
