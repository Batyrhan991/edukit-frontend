import { expect, test, type Page } from "@playwright/test";
import { signedInTeacher } from "./helpers";

const live = !!process.env.E2E_API_URL;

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
    await signedInTeacher(page, "games");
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

  test("teacher builds true/false, gap, matching, sequence and sorting games and a guest answers each", async ({ page, browser }) => {
    await signedInTeacher(page, "games");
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
      {
        type: "Последовательность",
        fill: async () => {
          await page.getByLabel("Задание").fill("Расставьте числа по возрастанию");
          for (const [n, value] of [["1", "Один"], ["2", "Два"], ["3", "Три"]]) await page.getByLabel(`Пункт ${n}`, { exact: true }).fill(value);
        },
        answer: async (guest: Page) => {
          // Пункты перемешаны сервером: поднимаем каждый нужный пункт на своё место кнопкой «выше».
          await guest.getByRole("button", { name: /^Ниже:/ }).first().waitFor();
          for (const [place, value] of [[0, "Один"], [1, "Два"]] as const) {
            for (let guard = 0; guard < 3; guard++) {
              const texts = await guest.locator("ol li span.flex-1").allInnerTexts();
              const at = texts.indexOf(value);
              if (at <= place) break;
              await guest.getByRole("button", { name: `Выше: ${value}` }).click();
            }
          }
        },
      },
      {
        type: "Сортировка",
        fill: async () => {
          await page.getByLabel("Задание").fill("Звери и птицы");
          await page.getByLabel("Группа 1", { exact: true }).fill("Звери");
          await page.getByLabel("Группа 2", { exact: true }).fill("Птицы");
          for (const [n, value] of [["1", "Кошка"], ["2", "Орёл"], ["3", "Кит"], ["4", "Сова"]]) await page.getByLabel(`Пункт ${n}`, { exact: true }).fill(value);
        },
        answer: async (guest: Page) => {
          for (const [item, group] of [["Кошка", "Звери"], ["Орёл", "Птицы"], ["Кит", "Звери"], ["Сова", "Птицы"]]) await guest.getByLabel(item).selectOption({ label: group });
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
