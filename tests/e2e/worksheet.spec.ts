import { expect, test } from "@playwright/test";
import { signedInTeacher } from "./helpers";

const live = !!process.env.E2E_API_URL;

test("worksheet page asks to sign in", async ({ page }) => {
  await page.goto("/ru/teacher/worksheet");
  await expect(page).toHaveURL(/\/ru\/login/);
});

test.describe("worksheet generator (live, sample AI)", () => {
  test.skip(!live, "Set E2E_API_URL to a running backend with ai.generators enabled");

  test("teacher creates a worksheet with a reminder and saves the sheet and the key", async ({ page }) => {
    await signedInTeacher(page, "ws");
    await page.goto("/ru/teacher/tools");
    await page.getByRole("link", { name: "Создать рабочий лист" }).click();
    await expect(page).toHaveURL(/\/ru\/teacher\/worksheet$/);
    await expect(page.getByTestId("credits")).toContainText("Стоимость рабочего листа: 2");

    await page.getByLabel("Предмет").fill("Русская литература");
    await page.getByLabel("Класс", { exact: true }).fill("7");
    await page.getByLabel("Тема").fill("Рассказ «Телеграмма»");
    await page.getByRole("button", { name: "Составить рабочий лист" }).click();

    const sheet = page.getByTestId("worksheet-document");
    await expect(sheet).toBeVisible({ timeout: 20_000 });
    await expect(sheet.getByTestId("worksheet-theory")).toBeVisible();
    await expect(sheet.getByTestId("quiz-question")).toHaveCount(6);
    await expect(sheet.getByTestId("quiz-key")).toHaveCount(0);
    await sheet.getByRole("button", { name: "Показать ключ" }).click();
    await expect(sheet.getByTestId("quiz-key")).toHaveCount(6);
    await expect(page.getByTestId("credits")).toContainText("Кредиты: 28");

    await page.getByRole("button", { name: "Сохранить в мои документы" }).click();
    await expect(page.getByText("Сохранено два документа.")).toBeVisible();
    await page.goto("/ru/teacher/documents?kind=worksheet");
    await expect(page.getByRole("link", { name: /Ключ: \[Учебный пример\] Рабочий лист/ })).toBeVisible();
  });
});
