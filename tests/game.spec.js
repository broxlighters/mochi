import { expect, test } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.goto("/");
  await page.evaluate(() => localStorage.clear());
  await page.reload();
});

test("renders a responsive playable habitat", async ({ page }) => {
  await expect(page.getByRole("main", { name: "原野生态区" })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "照料操作" }).getByRole("button")).toHaveCount(5);
  await expect(page.getByAltText(/Mochi/)).toBeVisible();

  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
  expect(overflow).toBe(false);
});

test("uses one wheel gesture per animated zoom level", async ({ page }) => {
  const shell = page.locator(".game-shell");
  const world = page.locator(".world");
  await world.hover();

  await page.mouse.wheel(0, -120);
  await expect(shell).toHaveClass(/zoom-in/);
  await expect(shell).toHaveAttribute("data-zoom", "cell");
  await expect(shell).not.toHaveClass(/is-zooming/);

  await page.mouse.wheel(0, 120);
  await expect(shell).toHaveClass(/zoom-out/);
  await expect(shell).toHaveAttribute("data-zoom", "pet");
  await expect(shell).not.toHaveClass(/is-zooming/);

  await page.mouse.wheel(0, 120);
  await page.mouse.wheel(0, 120);
  await expect(shell).toHaveAttribute("data-zoom", "field");
  await expect(shell).not.toHaveClass(/is-zooming/);

  await page.waitForTimeout(200);
  await page.mouse.wheel(0, 120);
  await expect(shell).toHaveAttribute("data-zoom", "space");
});

test("supports care, rest, zoom, lab, and play flows", async ({ page }) => {
  await page.getByRole("button", { name: "喂食" }).click();
  await expect(page.getByRole("dialog", { name: "选择食物" })).toBeVisible();
  await page.getByRole("button", { name: /喂食浆果碗/ }).click();

  await page.getByRole("button", { name: "放大视角" }).click();
  await expect(page.locator(".game-shell")).toHaveAttribute("data-zoom", "cell");
  await page.getByRole("button", { name: "缩小视角" }).click();

  await page.getByRole("button", { name: "休息" }).click();
  await expect(page.getByRole("button", { name: "唤醒" })).toBeVisible();
  await expect(page.locator(".scene-art")).toHaveAttribute("src", "/assets/island-night.svg");
  await page.getByRole("button", { name: "唤醒" }).click();

  await page.getByRole("button", { name: "实验室" }).click();
  await expect(page.getByRole("dialog", { name: "MOMO 生态实验室" })).toBeVisible();
  await page.getByRole("tab", { name: "商店" }).click();
  await expect(page.getByRole("button", { name: "购买一份浆果碗" })).toBeVisible();
  await page.getByRole("button", { name: "关闭", exact: true }).click();

  await page.getByRole("button", { name: "游戏" }).click();
  await expect(page.getByRole("dialog", { name: "星尘采集" })).toBeVisible();
  await page.getByRole("button", { name: "收集星尘" }).first().dispatchEvent("click");
  await expect(page.locator("#game-score")).toHaveText("10");
  await page.getByRole("button", { name: "退出游戏" }).click();
});

test("breeds a new generation and preserves lineage", async ({ page }) => {
  await page.evaluate(() => {
    const now = Date.now();
    localStorage.setItem(
      "momo-paradise-state-v1",
      JSON.stringify({
        name: "Mochi",
        xp: 400,
        coins: 100,
        bornAt: now,
        lastSeen: now,
        field: "land",
        unlockedFields: ["land", "water", "sky"],
      }),
    );
  });
  await page.reload();

  await page.getByRole("button", { name: "实验室" }).click();
  await page.getByRole("tab", { name: "基因" }).click();
  await page.getByRole("button", { name: /培育新蛋/ }).click();
  await page.getByRole("button", { name: "确认开启新一代" }).click();

  await expect(page.getByLabel("40 枚探索币")).toBeVisible();
  await page.getByRole("button", { name: "实验室" }).click();
  await expect(page.getByRole("dialog", { name: "MOMO 生态实验室" }).locator(".sheet-title p")).toContainText("第 2 代");
});

test("changes the evolved form with its habitat", async ({ page }) => {
  await page.evaluate(() => {
    const now = Date.now();
    localStorage.setItem(
      "momo-paradise-state-v1",
      JSON.stringify({
        xp: 400,
        coins: 80,
        bornAt: now,
        lastSeen: now,
        field: "land",
        unlockedFields: ["land", "water", "sky"],
      }),
    );
  });
  await page.reload();

  await page.getByRole("tab", { name: "水域" }).click();
  await expect(page.locator(".pet-sprite")).toHaveAttribute("src", "/assets/pet-water.svg");
  await page.getByRole("tab", { name: "云海" }).click();
  await expect(page.locator(".pet-sprite")).toHaveAttribute("src", "/assets/pet-sky.svg");
});
