import { expect, test } from "@playwright/test";
import { signedInTeacher } from "./helpers";

const live = !!process.env.E2E_API_URL;

test("lecture page asks to sign in", async ({ page }) => {
  await page.goto("/ru/teacher/lecture");
  await expect(page).toHaveURL(/\/ru\/login/);
});

test.describe("lecture generator (live, sample AI)", () => {
  test.skip(!live, "Set E2E_API_URL to a running backend with ai.generators enabled");

  test("teacher creates lecture notes and saves one document", async ({ page }) => {
    await signedInTeacher(page, "lc");
    await page.goto("/ru/teacher/tools");
    await page.getByRole("link", { name: "Создать конспект или лекцию" }).click();
    await expect(page).toHaveURL(/\/ru\/teacher\/lecture$/);
    await expect(page.getByTestId("credits")).toContainText("Стоимость конспекта: 2");

    await page.getByLabel("Предмет").fill("Русская литература");
    await page.getByLabel("Класс", { exact: true }).fill("7");
    await page.getByLabel("Тема").fill("Рассказ «Телеграмма»");
    await page.getByLabel("Вид").selectOption("lecture");
    await page.getByLabel("Объём").selectOption("short");
    await page.getByRole("button", { name: "Составить конспект" }).click();

    const lc = page.getByTestId("lecture-document");
    await expect(lc).toBeVisible({ timeout: 20_000 });
    await expect(lc.getByTestId("lecture-section")).toHaveCount(3);
    await expect(lc.getByTestId("lecture-plan").getByRole("listitem")).toHaveCount(3);
    await expect(lc.getByRole("heading", { name: "Словарь" })).toBeVisible();
    await expect(lc.getByRole("heading", { name: "Вопросы для закрепления" })).toBeVisible();
    await expect(page.getByTestId("credits")).toContainText("Кредиты: 28");

    await page.getByRole("button", { name: "Сохранить в мои документы" }).click();
    await expect(page.getByText("Документ сохранён.")).toBeVisible();
    await page.getByRole("link", { name: "Открыть документ" }).click();
    await expect(page.getByRole("heading", { name: "Вопросы для закрепления" })).toBeVisible();
    await page.goto("/ru/teacher/documents?kind=lecture");
    await expect(page.getByRole("link", { name: /\[Учебный пример\] Конспект/ })).toBeVisible();
  });
});
