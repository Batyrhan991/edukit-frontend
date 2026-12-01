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
  const email = `e2e-bill-${Date.now()}-${test.info().project.name}@school.test`;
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


test("billing page asks to sign in", async ({ page }) => {
  await page.goto("/ru/teacher/billing");
  await expect(page).toHaveURL(/\/ru\/login/);
});

test.describe("plans and practice payment (live)", () => {
  test.skip(!live, "Set E2E_API_URL to a running backend with billing enabled");

  test("teacher sees Free, gets a clear error for a bad promo code, pays for Pro and gets the credits", async ({ page }) => {
    await signedInTeacher(page);
    await page.goto("/ru/teacher/billing");
    await expect(page.getByTestId("current-plan")).toContainText("Free");
    await expect(page.getByText("Условия предварительные")).toBeVisible();
    const plans = page.getByTestId("plans");
    await expect(plans).toContainText("1 990 ₸");

    // Год: цена со скидкой 10 %.
    await page.getByText("Год (−10 %)").click();
    await expect(plans).toContainText("21 492 ₸");
    await page.getByText("Месяц", { exact: true }).click();

    await page.getByLabel("Промокод (если есть)").fill("NO-SUCH-CODE");
    await plans.getByRole("button", { name: "Выбрать Pro" }).click();
    await expect(page.getByText("Промокод не подходит")).toBeVisible();
    await page.getByLabel("Промокод (если есть)").fill("");

    await plans.getByRole("button", { name: "Выбрать Pro" }).click();
    await expect(page).toHaveURL(/\/ru\/teacher\/billing\/pay\//);
    await expect(page.getByText("Учебная оплата: настоящие деньги не списываются")).toBeVisible();
    await expect(page.getByTestId("payment-summary")).toContainText("1 990 ₸");
    await page.getByRole("button", { name: "Оплатить (учебно)" }).click();
    await expect(page.getByText(/Оплачено\. Тариф Pro действует до/)).toBeVisible();
    await expect(page.getByText(/г\.\./)).toHaveCount(0); // без двойной точки после даты

    await page.getByRole("link", { name: "К тарифам" }).click();
    await expect(page.getByTestId("current-plan")).toContainText("Pro");
    await expect(page.getByTestId("current-plan")).toContainText("300 кредитов AI в месяц");
    await expect(page.getByTestId("payments")).toContainText("Оплачено");
    // Кредиты доначислены сразу: 30 + 270.
    const credits = await (await page.request.get("/api/v1/credits")).json();
    expect(credits.balance).toBe(300);
    // Дешевле действующего — только после окончания периода; Premium — сразу.
    // Вернулись на страницу тарифов — кнопки не «крутятся» после прошлого нажатия.
    await expect(plans.getByRole("button", { name: "Продлить Pro" })).toBeEnabled();
    await expect(plans.getByRole("button", { name: "Выбрать Premium" })).toBeVisible();
    if ((page.viewportSize()?.width ?? 0) >= 1024) {
      await expect(page.getByRole("navigation", { name: "Разделы кабинета" }).filter({ visible: true }).getByRole("link", { name: "Тариф" })).toHaveAttribute("aria-current", "page");
    }
  });
});
