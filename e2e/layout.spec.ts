import { expect, test } from "@playwright/test";
import { startDemo } from "./helpers";

// Nothing may be wider than the screen, at 360px or on a desktop. (A row of
// dose names once pushed the whole family view off a phone screen.)
for (const who of ["Lakshmi", "Priya"] as const) {
  test(`every page fits the screen for ${who}`, async ({ page }) => {
    await startDemo(page, who);
    const paths = who === "Lakshmi" ? ["/today", "/visits", "/you"] : ["/today", "/medicines", "/medicines/new", "/visits", "/updates", "/you"];
    for (const p of paths) {
      await page.goto(p);
      const [layout, visible, scroll] = await page.evaluate(() => [window.innerWidth, window.visualViewport!.width, document.documentElement.scrollWidth]);
      expect(layout, `${p}: the layout is ${layout}px wide on a ${visible}px screen`).toBeLessThanOrEqual(Math.ceil(visible));
      expect(scroll, `${p} scrolls sideways`).toBeLessThanOrEqual(layout);
    }
  });
}

test("keyboard users can skip straight to the content", async ({ page }) => {
  await startDemo(page, "Priya");
  await page.keyboard.press("Tab");
  const skip = page.getByRole("link", { name: "Skip to content" });
  await expect(skip).toBeFocused();
  await expect(skip).toBeVisible();
});
