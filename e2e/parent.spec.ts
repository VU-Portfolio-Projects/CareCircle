import { expect, test } from "@playwright/test";
import { startDemo, switchTo } from "./helpers";

test.describe("Lakshmi, the person being cared for", () => {
  test("sees her morning in large text, marks a missed dose late, and can undo it @pinned-clock", async ({ page }) => {
    await startDemo(page, "Lakshmi");
    await expect(page.locator("html")).toHaveAttribute("data-text", "large");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Good morning, Lakshmi");
    // Three tabs, not five.
    const nav = page.getByRole("navigation", { name: "Main" });
    await expect(nav.getByRole("link")).toHaveText(["Today", "Visits", "You"]);

    const eight = page.getByRole("region", { name: "8:00 am" });
    await expect(eight.getByText(/Not taken$/)).toBeVisible();
    await expect(eight.getByText("Don't double up.", { exact: false })).toBeVisible();
    await eight.getByRole("button", { name: "I took it late" }).click();
    await expect(page.getByText("Marked Amlodipine as taken.")).toBeVisible();
    await expect(page.getByText("All done", { exact: false })).toHaveCount(0);
    await page.getByRole("button", { name: "Undo" }).click();
    await expect(page.getByText("Undone.")).toBeVisible();
    await expect(page.getByRole("region", { name: "8:00 am" }).getByRole("button", { name: "I took it late" })).toBeVisible();
  });

  test("skipping asks why, and the family sees the reason @pinned-clock", async ({ page }) => {
    await startDemo(page, "Lakshmi");
    const eight = page.getByRole("region", { name: "8:00 am" });
    await eight.getByRole("button", { name: "Skip…" }).first().click();
    await eight.getByLabel("Felt unwell").check();
    await eight.getByRole("button", { name: "Save as skipped" }).click();
    await expect(page.getByText("Marked Amlodipine as skipped.")).toBeVisible();
    await switchTo(page, "Priya");
    await page.getByRole("link", { name: "Updates" }).first().click();
    await expect(page.getByText("Lakshmi skipped Amlodipine 8 am: Felt unwell")).toBeVisible();
  });

  test("gets an on-screen reminder when a dose time comes round @pinned-clock", async ({ page }) => {
    await page.clock.install();
    // Wait until the app has fetched today's remaining dose times and set its timers.
    const loaded = page.waitForResponse((r) => r.url().includes("/api/reminders"));
    await startDemo(page, "Lakshmi");
    await (await loaded).finished();
    await page.waitForTimeout(300);
    await page.clock.fastForward("03:05:00");
    await expect(page.getByRole("alert").filter({ hasText: "time for Amoxicillin" })).toBeVisible();
  });

  test("can turn larger text off and back on", async ({ page }) => {
    await startDemo(page, "Lakshmi");
    await page.getByRole("link", { name: "You" }).first().click();
    const sw = page.getByRole("switch", { name: /Larger text/ });
    await expect(sw).toHaveAttribute("aria-checked", "true");
    await sw.click();
    await expect(page.locator("html")).toHaveAttribute("data-text", "normal");
    await page.getByRole("switch", { name: /Larger text/ }).click();
    await expect(page.locator("html")).toHaveAttribute("data-text", "large");
  });
});
