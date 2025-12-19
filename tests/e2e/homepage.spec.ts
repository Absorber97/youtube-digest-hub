import { test, expect } from "@playwright/test";

test.describe("Craftie Homepage", () => {
  test("should load homepage successfully", async ({ page }) => {
    await page.goto("/");

    // Check for main heading
    await expect(page.locator("h1")).toBeVisible();

    // Check page loaded
    await expect(page).toHaveTitle(/Craftie/i);
  });

  test("should have YouTube URL input field", async ({ page }) => {
    await page.goto("/");

    // Look for input field for YouTube URL
    const input = page.locator('input[type="text"], input[type="url"]').first();
    await expect(input).toBeVisible();
  });

  test("should have submit/process button", async ({ page }) => {
    await page.goto("/");

    // Look for button to process video
    const button = page.locator("button").first();
    await expect(button).toBeVisible();
  });
});
