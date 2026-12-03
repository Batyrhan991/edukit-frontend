import { expect, test } from "@playwright/test";
import { signedInTeacher } from "./helpers";

const live = !!process.env.E2E_API_URL;

test("test page asks to sign in", async ({ page }) => {
  await page.goto("/ru/teacher/test");
  await expect(page).toHaveURL(/\/ru\/login/);
});

test.describe("test generator (live, sample AI)", () => {
  test.skip(!live, "Set E2E_API_URL to a running backend with ai.generators enabled");

  test("teacher creates a test, the key is hidden, two documents are saved", async ({ page }) => {
    await signedInTeacher(page, "test");
    await page.goto("/ru/teacher/tools");
    await page.getByRole("link", { name: "Создать тест" }).click();
    await expect(page).toHaveURL(/\/ru\/teacher\/test$/);
    await expect(page.getByTestId("credits")).toContainText("Стоимость теста: 3");

    await page.getByLabel("Предмет").fill("Русская литература");
    await page.getByLabel("Класс", { exact: true }).fill("7");
    await page.getByLabel("Тема").fill("Рассказ «Телеграмма»");
    await page.getByLabel("Число вопросов (3–30)").fill("7");
    await page.getByTestId("quiz-type-extended").check();
    await page.getByRole("button", { name: "Составить тест" }).click();

    const doc = page.getByTestId("quiz-document");
    await expect(doc).toBeVisible({ timeout: 20_000 });
    await expect(doc.getByTestId("quiz-question")).toHaveCount(7);
    await expect(doc.getByTestId("quiz-key")).toHaveCount(0);
    await doc.getByRole("button", { name: "Показать ключ" }).click();
    await expect(doc.getByTestId("quiz-key")).toHaveCount(7);
    await expect(page.getByTestId("credits")).toContainText("Кредиты: 27");

    await page.getByRole("button", { name: "Сохранить в мои документы" }).click();
    await expect(page.getByText("Сохранено два документа.")).toBeVisible();
    await page.goto("/ru/teacher/documents?kind=test");
    await expect(page.getByRole("link", { name: /Ключ: \[Учебный пример\]/ })).toBeVisible();
  });
});
