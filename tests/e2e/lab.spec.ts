import { expect, test } from "@playwright/test";
import { signedInTeacher } from "./helpers";

const live = !!process.env.E2E_API_URL;

test("lab page asks to sign in", async ({ page }) => {
  await page.goto("/ru/teacher/lab");
  await expect(page).toHaveURL(/\/ru\/login/);
});

test.describe("lab generator (live, sample AI)", () => {
  test.skip(!live, "Set E2E_API_URL to a running backend with ai.generators enabled");

  test("teacher creates a laboratory work and saves the sheet and the key", async ({ page }) => {
    await signedInTeacher(page, "lab");
    await page.goto("/ru/teacher/tools");
    await page.getByRole("link", { name: "Создать лабораторную или практическую" }).click();
    await expect(page).toHaveURL(/\/ru\/teacher\/lab$/);
    await expect(page.getByTestId("credits")).toContainText("Стоимость работы: 2");

    await page.getByLabel("Предмет").fill("Физика");
    await page.getByLabel("Класс", { exact: true }).fill("8");
    await page.getByLabel("Тема").fill("Измерение плотности тела");
    await page.getByLabel("Вид работы").selectOption("lab");
    await page.getByRole("button", { name: "Составить работу" }).click();

    const lab = page.getByTestId("lab-document");
    await expect(lab).toBeVisible({ timeout: 20_000 });
    await expect(lab.getByTestId("lab-step")).toHaveCount(4);
    await expect(lab.getByTestId("lab-equipment")).toBeVisible();
    await expect(lab.getByTestId("lab-safety")).toBeVisible();
    await expect(lab.getByTestId("lab-table").getByRole("row")).toHaveCount(4);
    await expect(lab.getByTestId("lab-key")).toHaveCount(0);
    await lab.getByRole("button", { name: "Показать ключ" }).click();
    await expect(lab.getByTestId("lab-key")).toHaveCount(8);
    await expect(page.getByTestId("credits")).toContainText("Кредиты: 28");

    await page.getByRole("button", { name: "Сохранить в мои документы" }).click();
    await expect(page.getByText("Сохранено два документа.")).toBeVisible();
    await page.goto("/ru/teacher/documents?kind=lab");
    await expect(page.getByRole("link", { name: /Ключ: \[Учебный пример\] Лабораторная работа/ })).toBeVisible();
  });
});
