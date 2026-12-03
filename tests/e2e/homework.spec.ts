import { expect, test } from "@playwright/test";
import { signedInTeacher } from "./helpers";

const live = !!process.env.E2E_API_URL;

test("homework page asks to sign in", async ({ page }) => {
  await page.goto("/ru/teacher/homework");
  await expect(page).toHaveURL(/\/ru\/login/);
});

test.describe("homework generator (live, sample AI)", () => {
  test.skip(!live, "Set E2E_API_URL to a running backend with ai.generators enabled");

  test("teacher creates three-level homework and saves the sheet and the key", async ({ page }) => {
    await signedInTeacher(page, "hw");
    await page.goto("/ru/teacher/tools");
    await page.getByRole("link", { name: "Создать домашнее задание" }).click();
    await expect(page).toHaveURL(/\/ru\/teacher\/homework$/);
    await expect(page.getByTestId("credits")).toContainText("Стоимость домашнего задания: 2");

    await page.getByLabel("Предмет").fill("Русская литература");
    await page.getByLabel("Класс", { exact: true }).fill("7");
    await page.getByLabel("Тема").fill("Рассказ «Телеграмма»");
    await page.getByLabel("Заданий на каждом уровне (1–4)").fill("2");
    await page.getByRole("button", { name: "Составить домашнее задание" }).click();

    const hw = page.getByTestId("homework-document");
    await expect(hw).toBeVisible({ timeout: 20_000 });
    await expect(hw.getByTestId("homework-level")).toHaveCount(3);
    await expect(hw.getByRole("heading", { name: "Уровень C — творческий" })).toBeVisible();
    await expect(hw.getByTestId("quiz-question")).toHaveCount(6);
    await expect(hw.getByTestId("quiz-key")).toHaveCount(0);
    await hw.getByRole("button", { name: "Показать ключ" }).click();
    await expect(hw.getByTestId("quiz-key")).toHaveCount(6);
    await expect(page.getByTestId("credits")).toContainText("Кредиты: 28");

    await page.getByRole("button", { name: "Сохранить в мои документы" }).click();
    await expect(page.getByText("Сохранено два документа.")).toBeVisible();
    await page.goto("/ru/teacher/documents?kind=homework");
    await expect(page.getByRole("link", { name: /Ключ: \[Учебный пример\] Домашнее задание/ })).toBeVisible();
  });
});
