import { expect, test } from "@playwright/test";
import { signedInTeacher } from "./helpers";

const live = !!process.env.E2E_API_URL;

test("methodical page asks to sign in", async ({ page }) => {
  await page.goto("/ru/teacher/methodical");
  await expect(page).toHaveURL(/\/ru\/login/);
});

test.describe("methodical generator (live, sample AI)", () => {
  test.skip(!live, "Set E2E_API_URL to a running backend with ai.generators enabled");

  test("teacher creates a methodological development and saves one document", async ({ page }) => {
    await signedInTeacher(page, "met");
    await page.goto("/ru/teacher/tools");
    await page.getByRole("link", { name: "Создать методический материал" }).click();
    await expect(page).toHaveURL(/\/ru\/teacher\/methodical$/);
    await expect(page.getByTestId("credits")).toContainText("Стоимость материала: 2");

    await page.getByLabel("Предмет").fill("Русская литература");
    await page.getByLabel("Класс", { exact: true }).fill("7");
    await page.getByLabel("Тема").fill("Рассказ «Телеграмма»");
    await page.getByLabel("Вид материала").selectOption("development");
    await page.getByRole("button", { name: "Составить материал" }).click();

    const m = page.getByTestId("methodical-document");
    await expect(m).toBeVisible({ timeout: 20_000 });
    await expect(m.getByTestId("methodical-section")).toHaveCount(3);
    await expect(m.getByTestId("methodical-stages").getByRole("row")).toHaveCount(5);
    await expect(m.getByText("Всего: 40 мин")).toBeVisible();
    await expect(page.getByTestId("credits")).toContainText("Кредиты: 28");

    await page.getByRole("button", { name: "Сохранить в мои документы" }).click();
    await expect(page.getByText("Документ сохранён.")).toBeVisible();
    await page.goto("/ru/teacher/documents?kind=methodical");
    await expect(page.getByRole("link", { name: /\[Учебный пример\] Методическая разработка/ })).toBeVisible();
  });
});
