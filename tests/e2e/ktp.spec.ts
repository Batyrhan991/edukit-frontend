import { expect, test } from "@playwright/test";
import { signedInTeacher } from "./helpers";

const live = !!process.env.E2E_API_URL;

test("KTP page asks to sign in", async ({ page }) => {
  await page.goto("/ru/teacher/ktp");
  await expect(page).toHaveURL(/\/ru\/login/);
});

test.describe("KTP generator (live, sample AI)", () => {
  test.skip(!live, "Set E2E_API_URL to a running backend with ai.generators enabled");

  test("teacher creates a first-term plan with calendar dates and saves it", async ({ page }) => {
    await signedInTeacher(page, "ktp");
    await page.goto("/ru/teacher/tools");
    await page.getByRole("link", { name: "Создать КТП" }).click();
    await expect(page).toHaveURL(/\/ru\/teacher\/ktp$/);
    const credits = page.getByTestId("credits");
    await expect(credits).toContainText("Стоимость КТП: 3");

    // Без дней недели — подсказка, без запроса.
    await page.getByLabel("Предмет").fill("Русская литература");
    await page.getByLabel("Класс", { exact: true }).fill("7");
    await page.getByTestId("ktp-day-1").uncheck();
    await page.getByTestId("ktp-day-4").uncheck();
    await page.getByRole("button", { name: "Составить КТП" }).click();
    await expect(page.getByText("Проверьте значение.")).toBeVisible();

    await page.getByTestId("ktp-day-1").check();
    await page.getByTestId("ktp-day-4").check();
    await page.getByRole("button", { name: "Составить КТП" }).click();
    const plan = page.getByTestId("ktp-document");
    await expect(plan).toBeVisible({ timeout: 20_000 });
    await expect(plan.getByRole("heading", { name: /1 четверть · Уроков: 15/ })).toBeVisible();
    await expect(plan.getByRole("cell", { name: "03.09.2026" })).toBeVisible();
    await expect(page.getByTestId("ktp-hours")).toContainText("Всего часов: 15");
    await expect(credits).toContainText("Кредиты: 27");

    await page.getByRole("button", { name: "Сохранить в мои документы" }).click();
    await page.getByRole("link", { name: "Открыть документ" }).click();
    await expect(page).toHaveURL(/\/ru\/teacher\/documents\//);
    await expect(page.getByRole("textbox").getByText("03.09.2026")).toBeVisible();

    await page.goto("/ru/teacher/documents?kind=ktp");
    await expect(page.getByRole("link", { name: "Календарно-тематический план: Русская литература, 7 класс" })).toBeVisible();
  });
});
