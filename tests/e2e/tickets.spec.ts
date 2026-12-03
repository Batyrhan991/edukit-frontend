import { expect, test } from "@playwright/test";
import { signedInTeacher } from "./helpers";

const live = !!process.env.E2E_API_URL;

test("tickets page asks to sign in", async ({ page }) => {
  await page.goto("/ru/teacher/tickets");
  await expect(page).toHaveURL(/\/ru\/login/);
});

test.describe("tickets generator (live, sample AI)", () => {
  test.skip(!live, "Set E2E_API_URL to a running backend with ai.generators enabled");

  test("teacher creates exam tickets and saves the tickets and the key", async ({ page }) => {
    await signedInTeacher(page, "tk");
    await page.goto("/ru/teacher/tools");
    await page.getByRole("link", { name: "Создать экзаменационные билеты" }).click();
    await expect(page).toHaveURL(/\/ru\/teacher\/tickets$/);
    await expect(page.getByTestId("credits")).toContainText("Стоимость билетов: 3");

    await page.getByLabel("Предмет").fill("Русская литература");
    await page.getByLabel("Класс", { exact: true }).fill("7");
    await page.getByLabel("Темы или разделы экзамена").fill("Рассказ «Телеграмма»; поэзия XIX века");
    await page.getByLabel("Число билетов (5–30)").fill("5");
    await page.getByLabel("Вопросов в билете (2–4)").fill("3");
    await page.getByRole("button", { name: "Составить билеты" }).click();

    const doc = page.getByTestId("tickets-document");
    await expect(doc).toBeVisible({ timeout: 20_000 });
    await expect(doc.getByTestId("ticket")).toHaveCount(5);
    await expect(doc.getByTestId("ticket-question")).toHaveCount(15);
    await expect(doc.locator('[data-type="practice"]')).toHaveCount(5);
    await expect(doc.getByTestId("ticket-key")).toHaveCount(0);
    await doc.getByRole("button", { name: "Показать ключ" }).click();
    await expect(doc.getByTestId("ticket-key")).toHaveCount(15);
    await expect(page.getByTestId("credits")).toContainText("Кредиты: 27");

    await page.getByRole("button", { name: "Сохранить в мои документы" }).click();
    await expect(page.getByText("Сохранено два документа.")).toBeVisible();
    await page.goto("/ru/teacher/documents?kind=tickets");
    await expect(page.getByRole("link", { name: /Ключ: \[Учебный пример\] Экзаменационные билеты/ })).toBeVisible();
  });
});
