import { expect, type Page } from "@playwright/test";

export type Who = "Lakshmi" | "Priya" | "Arjun";

/** Starts a fresh private demo circle as one of its three people. */
export async function startDemo(page: Page, who: Who) {
  await page.goto("/");
  await page.getByRole("button", { name: new RegExp(`^${who}`) }).click();
  await expect(page).toHaveURL(/\/today$/);
  await expect(page.getByText("Demo circle.")).toBeVisible();
}

/** In a demo circle, switches to another of its people with the demo bar. */
export async function switchTo(page: Page, who: Who) {
  await page.getByRole("button", { name: who, exact: true }).click();
  await expect(page.getByText(new RegExp(`You're ${who}`))).toBeVisible();
}
