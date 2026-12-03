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
  const email = `e2e-games-${Date.now()}-${test.info().project.name}@school.test`;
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

test("games page asks to sign in", async ({ page }) => {
  await page.goto("/ru/teacher/games");
  await expect(page).toHaveURL(/\/ru\/login/);
});

test("join page checks the PIN and nickname before sending", async ({ page }) => {
  await page.goto("/ru/play?pin=12");
  await page.getByLabel("Ник").fill("Сокол");
  await page.getByRole("button", { name: "Войти" }).last().click();
  await expect(page.locator("#join-error")).toContainText("PIN — это 6 цифр.");
  await page.getByLabel("PIN-код").fill("123456");
  await page.getByLabel("Ник").fill("+7 701 123 45 67");
  await page.getByRole("button", { name: "Войти" }).last().click();
  await expect(page.locator("#join-error")).toContainText("телефон");
});

test.describe("quiz game (live)", () => {
  test.skip(!live, "Set E2E_API_URL to a running backend with the games module enabled");

  test("teacher builds a quiz, a guest joins by PIN, answers and sees the result", async ({ page, browser }) => {
    await signedInTeacher(page);
    // На телефоне меню свёрнуто — переходим по адресу; пункт меню проверяется на компьютере.
    if (test.info().project.name === "desktop") await page.getByRole("link", { name: "Игры" }).first().click();
    else await page.goto("/ru/teacher/games");
    await expect(page).toHaveURL(/\/ru\/teacher\/games$/);
    await page.getByRole("link", { name: "Викторина", exact: true }).click();

    await page.getByLabel("Название игры").fill("Проверка: сложение");
    await page.getByLabel("Текст вопроса").fill("Сколько будет 2 + 2?");
    for (const [letter, value] of [["A", "3"], ["B", "4"], ["C", "5"], ["D", "6"]]) {
      await page.getByLabel(`Вариант ${letter}`, { exact: true }).fill(value);
    }
    await page.getByLabel("Вариант A: Верный").uncheck();
    await page.getByLabel("Вариант B: Верный").check();
    await page.getByRole("button", { name: "Сохранить", exact: true }).click();
    await expect(page).toHaveURL(/\/ru\/teacher\/games\/[0-9a-f-]{36}$/);

    await page.getByRole("button", { name: "Начать игру" }).click();
    await page.getByRole("button", { name: "Открыть комнату" }).click();
    await expect(page).toHaveURL(/\/ru\/teacher\/games\/rooms\/[0-9a-f-]{36}$/);
    const pin = (await page.locator("p.font-mono").first().innerText()).trim();
    expect(pin).toMatch(/^\d{6}$/);
    await expect(page.getByRole("img", { name: "QR-код для входа в игру" })).toBeVisible();

    // Гость — отдельный браузер без входа в EduKit.
    const guest = await (await browser.newContext()).newPage();
    await guest.goto(`/ru/play?pin=${pin}`);
    await guest.getByLabel("Ник").fill("Сокол");
    await guest.getByRole("button", { name: "Войти" }).last().click();
    await expect(guest.getByText("Вы в игре!")).toBeVisible();
    await expect(page.getByText("Участники (1 из 30)")).toBeVisible();

    await page.getByRole("button", { name: "Начать", exact: true }).click();
    await guest.getByRole("radio", { name: /4/ }).click();
    await guest.getByRole("button", { name: "Ответить" }).click();
    // Ответили все — решение показывается сразу, баллы считает сервер.
    await expect(guest.getByText(/Верно! \+\d+/)).toBeVisible();
    await expect(page.getByText("Верный ответ").first()).toBeVisible();

    await page.getByRole("button", { name: "Показать итоги" }).click();
    await expect(page.getByRole("heading", { name: "Итоги игры" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Скачать Excel" })).toBeVisible();
    await expect(guest.getByText("Игра окончена")).toBeVisible();
    await guest.context().close();
  });

  test("teacher builds true/false, gap and matching games and a guest answers each", async ({ page, browser }) => {
    await signedInTeacher(page);
    const games = [
      {
        type: "Правда или ложь",
        fill: async () => {
          await page.getByLabel("Утверждение").fill("Вода кипит при 100 °C");
          await page.getByLabel("Это правда").check();
        },
        answer: async (guest: Page) => {
          await guest.getByRole("radio", { name: "Правда" }).click();
        },
      },
      {
        type: "Пропуски",
        fill: async () => {
          await page.getByLabel("Предложение с пропуском").fill("Столица Казахстана — ___.");
          await page.getByLabel("Ответ 1", { exact: true }).fill("Астана");
        },
        answer: async (guest: Page) => {
          await guest.getByLabel("Ваш ответ").fill(" астана ");
        },
      },
      {
        type: "Соответствия",
        fill: async () => {
          await page.getByLabel("Задание").fill("Соедините пример и ответ");
          await page.getByLabel("Пара 1: Слева").fill("2 + 2");
          await page.getByLabel("Пара 1: Справа").fill("4");
          await page.getByLabel("Пара 2: Слева").fill("3 + 3");
          await page.getByLabel("Пара 2: Справа").fill("6");
          await page.getByRole("button", { name: "Убрать пару 3" }).click();
        },
        answer: async (guest: Page) => {
          await guest.getByLabel("2 + 2").selectOption({ label: "4" });
          await guest.getByLabel("3 + 3").selectOption({ label: "6" });
        },
      },
    ];

    for (const game of games) {
      await page.goto("/ru/teacher/games");
      await page.getByRole("link", { name: game.type, exact: true }).click();
      await expect(page.getByRole("heading", { name: `Новая игра: ${game.type}` })).toBeVisible();
      await page.getByLabel("Название игры").fill(`Проверка: ${game.type}`);
      await game.fill();
      await page.getByLabel("Время на ответ").selectOption({ label: "Без таймера" });
      await page.getByRole("button", { name: "Сохранить", exact: true }).click();
      await expect(page).toHaveURL(/\/ru\/teacher\/games\/[0-9a-f-]{36}$/);
      await page.getByRole("button", { name: "Начать игру" }).click();
      await page.getByRole("button", { name: "Открыть комнату" }).click();
      await expect(page).toHaveURL(/\/ru\/teacher\/games\/rooms\/[0-9a-f-]{36}$/);
      const pin = (await page.locator("p.font-mono").first().innerText()).trim();

      const guest = await (await browser.newContext()).newPage();
      await guest.goto(`/ru/play?pin=${pin}`);
      await guest.getByLabel("Ник").fill("Сокол");
      await guest.getByRole("button", { name: "Войти" }).last().click();
      await expect(guest.getByText("Вы в игре!")).toBeVisible();
      await page.getByRole("button", { name: "Начать", exact: true }).click();
      await game.answer(guest);
      await guest.getByRole("button", { name: "Ответить" }).click();
      await expect(guest.getByText(/Верно! \+\d+/)).toBeVisible();
      await page.getByRole("button", { name: "Показать итоги" }).click();
      await expect(page.getByRole("heading", { name: "Итоги игры" })).toBeVisible();
      await guest.context().close();
    }
  });
});
