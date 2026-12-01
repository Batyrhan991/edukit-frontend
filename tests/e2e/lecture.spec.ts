import { expect, test, type Page } from "@playwright/test";

const live = !!process.env.E2E_API_URL;
const mailpit = process.env.E2E_MAILPIT_URL ?? "http://localhost:8025";
const password = "e2e long passphrase";

async function verifyLink(email: string): Promise<string> {
  for (let attempt = 0; attempt < 30; attempt++) {
    const list = await (await fetch(`${mailpit}/api/v1/search?query=${encodeURIComponent(`to:"${email}"`)}&limit=20`)).json();
    const message = list.messages.find((m: { To: { Address: string }[] }) => m.To[0].Address === email);
    if (message) {
      const full = await (await fetch(`${mailpit}/api/v1/message/${message.ID}`)).json();
      const match = (full.Text as string).match(/https?:\/\/\S+\/verify-email\?\S+/);
      if (match) return match[0];
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`No verify-email message for ${email}`);
}

async function signedInTeacher(page: Page) {
  const email = `e2e-lc-${Date.now()}-${test.info().project.name}@school.test`;
  await page.goto("/ru/register");
  await page.getByLabel("Имя", { exact: true }).fill("Тест");
  await page.getByLabel("Фамилия").fill("Учитель");
  await page.getByLabel("Электронная почта").fill(email);
  await page.getByLabel("Пароль", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Создать аккаунт" }).click();
  await expect(page.getByText("Проверьте почту")).toBeVisible();
  const link = new URL(await verifyLink(email));
  await page.goto(link.pathname + link.search);
  await expect(page.getByText("Почта подтверждена")).toBeVisible();
  await page.goto("/ru/login");
  await page.getByLabel("Почта или логин").fill(email);
  await page.getByLabel("Пароль", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Войти" }).last().click();
  await expect(page).toHaveURL(/\/ru\/teacher$/);
}

test("lecture page asks to sign in", async ({ page }) => {
  await page.goto("/ru/teacher/lecture");
  await expect(page).toHaveURL(/\/ru\/login/);
});

test.describe("lecture generator (live, sample AI)", () => {
  test.skip(!live, "Set E2E_API_URL to a running backend with ai.generators enabled");

  test("teacher creates lecture notes and saves one document", async ({ page }) => {
    await signedInTeacher(page);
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
