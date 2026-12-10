import { expect, test } from "@playwright/test";

// Fails if the production build ships without its CSS or fonts (the page would render as plain browser defaults).
test("the production build is styled", async ({ page }) => {
  await page.goto("/");
  const css = await page.evaluate(() => [...document.styleSheets].reduce((n, s) => n + (s.href ? 1 : 0), 0));
  expect(css).toBeGreaterThan(0);
  const body = await page.evaluate(() => {
    const s = getComputedStyle(document.body);
    return { font: s.fontFamily, bg: s.backgroundColor };
  });
  expect(body.font).toMatch(/Atkinson/i);
  expect(["rgb(250, 247, 242)", "rgb(21, 18, 26)"]).toContain(body.bg);
  const h1 = page.getByRole("heading", { level: 1 });
  expect(parseFloat(await h1.evaluate((el) => getComputedStyle(el).fontSize))).toBeGreaterThan(30);
  await page.evaluate(() => document.fonts.ready);
  expect(await page.evaluate(() => document.fonts.check('700 20px "Atkinson Hyperlegible Next"') || [...document.fonts].some((f) => /Atkinson/.test(f.family) && f.status === "loaded"))).toBe(true);
  // Buttons are big enough to tap.
  const box = await page.getByRole("button", { name: /^Priya/ }).boundingBox();
  expect(box!.height).toBeGreaterThanOrEqual(44);
});

test("installable: manifest, icons and service worker are served", async ({ request }) => {
  const m = await (await request.get("/manifest.webmanifest")).json();
  expect(m.display).toBe("standalone");
  expect(m.start_url).toBe("/today");
  for (const i of m.icons) expect((await request.get(i.src)).status()).toBe(200);
  expect((await request.get("/sw.js")).status()).toBe(200);
});
