import { expect, test } from "@playwright/test";
import { startDemo, switchTo } from "./helpers";

test.describe("Priya and Arjun, the family", () => {
  test("sees the day, the alerts, and volunteers for the visit", async ({ page }) => {
    await startDemo(page, "Priya");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Lakshmi's day");
    await expect(page.getByRole("list", { name: "Today's dose times" })).toBeVisible();
    await expect(page.getByText("Atorvastatin runs out in 5 days")).toBeVisible();
    await page.getByRole("button", { name: "I'll go with Lakshmi" }).click();
    await expect(page.getByText("Nobody is going with Lakshmi")).toHaveCount(0);
    await page.getByRole("link", { name: "Visits" }).first().click();
    await expect(page.getByRole("listitem").filter({ hasText: "Cardiology" }).getByText("You're going")).toBeVisible();
  });

  test("asks before marking an evening dose in the morning @pinned-clock", async ({ page }) => {
    await startDemo(page, "Priya");
    await page.locator("summary").filter({ hasText: "8:00 pm" }).click();
    const evening = page.getByRole("region", { name: "8:00 pm" });
    await evening.getByRole("button", { name: "I've taken all 2" }).click();
    await expect(evening.getByText("These aren't due until 8:00 pm")).toBeVisible();
    await evening.getByRole("button", { name: "Yes, I took them" }).click();
    await expect(page.getByText("Marked 2 medicines as taken.")).toBeVisible();
  });

  test("records a refill and adds a medicine", async ({ page }) => {
    await startDemo(page, "Priya");
    await page.getByRole("link", { name: "Medicines" }).first().click();
    await page.getByRole("link", { name: /Atorvastatin/ }).click();
    await page.getByLabel("Got a refill? How many?").fill("30");
    await page.getByRole("button", { name: "Add to stock" }).click();
    await expect(page.getByText("Added 30.")).toBeVisible();
    await expect(page.getByText("35 tablets left")).toBeVisible();

    await page.goto("/medicines/new");
    await page.getByLabel("Name, as written on the strip").fill("Pantoprazole");
    await page.getByLabel("Strength").fill("40 mg");
    await page.getByLabel("How many are in the house now").fill("28");
    await page.getByRole("button", { name: "Add medicine" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Pantoprazole" })).toBeVisible();
    await expect(page.getByText("Every day at 8:00 am")).toBeVisible();
  });

  test("Arjun can't change prescriptions, and the demo bar switches people", async ({ page }) => {
    await startDemo(page, "Priya");
    await switchTo(page, "Arjun");
    await page.getByRole("link", { name: "Medicines" }).first().click();
    await expect(page.getByText("Only caregivers can add or change medicines.")).toBeVisible();
    await expect(page.getByRole("link", { name: "Add a medicine" })).toHaveCount(0);
    await page.goto("/medicines/new");
    await expect(page).toHaveURL(/\/medicines$/);
    await page.getByRole("link", { name: "You" }).first().click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Arjun Iyer");
  });

  test("signing out goes back to the welcome page", async ({ page }) => {
    await startDemo(page, "Arjun");
    await page.getByRole("link", { name: "You" }).first().click();
    await page.getByRole("button", { name: "Sign out" }).click();
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Know Amma took her medicines");
    await page.goto("/today");
    await expect(page).toHaveURL(/\/\?signedout=1$/);
  });
});

test("flags the missed morning dose of the blood pressure tablet @pinned-clock", async ({ page }) => {
  await startDemo(page, "Arjun");
  await expect(page.getByText("Amlodipine at 8 am hasn't been marked")).toBeVisible();
});
