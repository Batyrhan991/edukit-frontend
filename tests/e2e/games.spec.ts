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

  test("teacher builds every word and step game and a guest answers each", async ({ page, browser }) => {
    test.setTimeout(240_000); // восемь игр подряд — каждая от создания до итогов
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
      {
        type: "Карточки",
        fill: async () => {
          await page.getByLabel("Вопрос на карточке").fill("Столица Казахстана?");
          await page.getByLabel("Ответ 1", { exact: true }).fill("Астана");
        },
        answer: async (guest: Page) => {
          await guest.getByLabel("Ваш ответ").fill("Астана");
        },
      },
      {
        type: "Угадай слово",
        fill: async () => {
          await page.getByLabel("Подсказка").fill("Домашнее животное");
          await page.getByLabel("Загаданное слово").fill("Кот");
        },
        answer: async (guest: Page) => {
          for (const letter of ["к", "о", "т"]) {
            await guest.getByLabel("Буква").fill(letter);
            await guest.getByRole("button", { name: "Проверить букву" }).click();
            await expect(guest.getByLabel("Буква").or(guest.getByText(/Верно!/))).toBeVisible();
          }
        },
      },
      {
        type: "Память",
        fill: async () => {
          await page.getByLabel("Задание").fill("Найдите пары");
          await page.getByLabel("Пара 1: Слева").fill("2 + 2");
          await page.getByLabel("Пара 1: Справа").fill("4");
          await page.getByLabel("Пара 2: Слева").fill("3 + 3");
          await page.getByLabel("Пара 2: Справа").fill("6");
          await page.getByRole("button", { name: "Убрать пару 3" }).click();
        },
        answer: async (guest: Page) => {
          // Открываем по две и запоминаем лица, затем собираем оставшиеся пары. Пока ход отправляется, карточки
          // заблокированы — перед каждым нажатием ждём, когда карточка снова доступна.
          const partner: Record<string, string> = { "2 + 2": "4", "4": "2 + 2", "3 + 3": "6", "6": "3 + 3" };
          const card = (i: number) => guest.getByRole("button", { name: new RegExp(`^Карточка ${i + 1}:`) });
          const flip = async (i: number) => {
            await expect(card(i)).toBeEnabled();
            await card(i).click();
            await expect(card(i)).not.toHaveAttribute("aria-label", /закрыта$/);
            return ((await card(i).getAttribute("aria-label")) ?? "").split(": ")[1];
          };
          const seen: string[] = [];
          const done = new Set<number>();
          for (const [a, b] of [[0, 1], [2, 3]]) {
            seen[a] = await flip(a);
            seen[b] = await flip(b);
            if (partner[seen[a]] === seen[b]) [a, b].forEach((x) => done.add(x));
          }
          for (const i of [0, 1, 2, 3]) {
            if (done.has(i)) continue;
            const j = seen.indexOf(partner[seen[i]]);
            await flip(i);
            await flip(j);
            [i, j].forEach((x) => done.add(x));
          }
        },
      },
      {
        type: "Кроссворд",
        fill: async () => {
          await page.getByLabel("Задание").fill("Животные");
          await page.getByLabel("Слово 1", { exact: true }).fill("кот");
          await page.getByLabel("Подсказка к слову 1").fill("Мурлыка");
          await page.getByLabel("Слово 2", { exact: true }).fill("ток");
          await page.getByLabel("Подсказка к слову 2").fill("Электрический заряд течёт");
          await page.getByRole("button", { name: "Убрать слово 3" }).click();
        },
        answer: async (guest: Page) => {
          await guest.getByLabel(/Мурлыка/).fill("кот");
          await guest.getByLabel(/Электрический/).fill("ток");
          await guest.getByRole("button", { name: "Сдать кроссворд" }).click();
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
      if (await guest.getByRole("button", { name: "Ответить" }).isVisible()) await guest.getByRole("button", { name: "Ответить" }).click();
      await expect(guest.getByText(/Верно! \+\d+/)).toBeVisible();
      await page.getByRole("button", { name: "Показать итоги" }).click();
      await expect(page.getByRole("heading", { name: "Итоги игры" })).toBeVisible();
      await guest.context().close();
    }
  });
});

test.describe("team mode (live)", () => {
  test.skip(!live, "Set E2E_API_URL to a running backend with the games module enabled");

  test("teacher opens a room with teams chosen by students and sees team scores", async ({ page, browser }) => {
    await signedInTeacher(page, "teams");
    await page.goto("/ru/teacher/games/new?type=truefalse");
    await page.getByLabel("Название игры").fill("Команды: правда или ложь");
    await page.getByLabel("Утверждение").fill("Вода кипит при 100 °C");
    await page.getByLabel("Время на ответ").selectOption({ label: "Без таймера" });
    await page.getByRole("button", { name: "Сохранить", exact: true }).click();
    await expect(page).toHaveURL(/\/ru\/teacher\/games\/[0-9a-f-]{36}$/);
    await page.getByRole("button", { name: "Начать игру" }).click();
    await page.getByLabel("Команды").selectOption({ label: "2 команды" });
    await page.getByLabel("Ученики выбирают команду сами").check();
    await page.getByRole("button", { name: "Открыть комнату" }).click();
    await expect(page).toHaveURL(/\/ru\/teacher\/games\/rooms\/[0-9a-f-]{36}$/);
    const pin = (await page.locator("p.font-mono").first().innerText()).trim();

    const guest = await (await browser.newContext()).newPage();
    await guest.goto(`/ru/play?pin=${pin}`);
    await guest.getByLabel("Ник").fill("Сокол");
    await guest.getByRole("button", { name: "Войти" }).last().click();
    await expect(guest.getByText("Выберите команду").first()).toBeVisible();
    await guest.getByLabel("Команда 2").check();
    await guest.getByRole("button", { name: "Войти" }).last().click();
    await expect(guest.getByText("Вы в игре!")).toBeVisible();
    await expect(guest.getByText("Сокол · Команда 2")).toBeVisible();

    await page.getByRole("button", { name: "Начать", exact: true }).click();
    await guest.getByRole("radio", { name: "Правда" }).click();
    await guest.getByRole("button", { name: "Ответить" }).click();
    await expect(guest.getByText(/Верно! \+\d+/)).toBeVisible();
    await expect(page.getByRole("heading", { name: "Счёт команд" })).toBeVisible();
    await expect(page.getByRole("listitem").filter({ hasText: "Команда 2" }).first()).toContainText("1000");
    await guest.context().close();
  });
});

test.describe("homework game (live)", () => {
  test.skip(!live, "Set E2E_API_URL to a running backend with the games module enabled");

  test("teacher opens a game as homework; a student goes through it alone, answers and skips", async ({ page, browser }) => {
    await signedInTeacher(page, "homework");
    await page.goto("/ru/teacher/games/new?type=truefalse");
    await page.getByLabel("Название игры").fill("Домашка: правда или ложь");
    for (const [i, text] of ["Вода кипит при 100 °C", "Солнце вращается вокруг Земли"].entries()) {
      if (i > 0) await page.getByRole("button", { name: "Добавить вопрос" }).click();
      await page.locator("ol > li").nth(i).getByLabel("Утверждение").fill(text);
    }
    await page.getByRole("button", { name: "Сохранить", exact: true }).click();
    await expect(page).toHaveURL(/\/ru\/teacher\/games\/[0-9a-f-]{36}$/);
    await page.getByRole("button", { name: "Начать игру" }).click();
    await page.getByLabel("Домашнее задание — каждый сам до срока").check();
    await expect(page.getByLabel("Команды")).toHaveCount(0);
    await page.getByRole("button", { name: "Открыть комнату" }).click();
    await expect(page).toHaveURL(/\/ru\/teacher\/games\/rooms\/[0-9a-f-]{36}$/);
    await expect(page.getByText(/домашнее задание до/)).toBeVisible();
    await expect(page.getByRole("button", { name: "Начать", exact: true })).toHaveCount(0);
    const pin = (await page.locator("p.font-mono").first().innerText()).trim();

    const student = await (await browser.newContext()).newPage();
    await student.goto(`/ru/play?pin=${pin}`);
    await student.getByLabel("Ник").fill("Сова");
    await student.getByRole("button", { name: "Войти" }).last().click();
    await expect(student.getByText(/Домашнее задание до/)).toBeVisible();
    await expect(student.getByText("Вопрос 1 из 2")).toBeVisible();
    await student.getByRole("radio", { name: "Правда" }).click();
    await student.getByRole("button", { name: "Ответить" }).click();
    await expect(student.getByText(/Верно! \+\d+/)).toBeVisible();
    await student.getByRole("button", { name: "Следующий вопрос" }).click();
    await expect(student.getByText("Вопрос 2 из 2")).toBeVisible();
    student.once("dialog", (dialog) => void dialog.accept());
    await student.getByRole("button", { name: "Пропустить вопрос" }).click();
    await expect(student.getByRole("heading", { name: "Игра окончена" })).toBeVisible();

    await expect(page.getByText("вопросов: 2 из 2")).toBeVisible();
    await student.context().close();
  });
});

test.describe("gap analysis (live)", () => {
  test.skip(!live, "Set E2E_API_URL to a running backend with the games module enabled");

  test("after the game the teacher runs the AI gap analysis for one credit", async ({ page, browser }) => {
    await signedInTeacher(page, "gaps");
    await page.goto("/ru/teacher/games/new?type=truefalse");
    await page.getByLabel("Название игры").fill("Анализ: правда или ложь");
    await page.getByLabel("Утверждение").fill("Вода кипит при 100 °C");
    await page.getByLabel("Время на ответ").selectOption({ label: "Без таймера" });
    await page.getByRole("button", { name: "Сохранить", exact: true }).click();
    await expect(page).toHaveURL(/\/ru\/teacher\/games\/[0-9a-f-]{36}$/);
    await page.getByRole("button", { name: "Начать игру" }).click();
    await page.getByRole("button", { name: "Открыть комнату" }).click();
    await expect(page).toHaveURL(/\/ru\/teacher\/games\/rooms\/[0-9a-f-]{36}$/);
    const pin = (await page.locator("p.font-mono").first().innerText()).trim();

    const student = await (await browser.newContext()).newPage();
    await student.goto(`/ru/play?pin=${pin}`);
    await student.getByLabel("Ник").fill("Барс");
    await student.getByRole("button", { name: "Войти" }).last().click();
    await expect(student.getByText("Вы в игре!")).toBeVisible();
    await page.getByRole("button", { name: "Начать", exact: true }).click();
    await student.getByRole("radio", { name: "Ложь" }).click();
    await student.getByRole("button", { name: "Ответить" }).click();
    await expect(student.getByText("Неверно").first()).toBeVisible();
    await student.context().close();

    page.once("dialog", (dialog) => void dialog.accept());
    await page.getByRole("button", { name: "Завершить игру" }).click();
    await page.getByRole("button", { name: "Проанализировать · 1 кр." }).click();
    await expect(page.getByText("Вопросы: 1")).toBeVisible({ timeout: 15000 });
    await expect(page.getByText("Анализ не влияет на оценки.")).toBeVisible();
  });
});

test.describe("jeopardy (live)", () => {
  test.skip(!live, "Set E2E_API_URL to a running backend with the games module enabled");

  test("teacher picks cells on the board; right answers add the value, wrong ones subtract it", async ({ page, browser }) => {
    await signedInTeacher(page, "jeopardy");
    await page.goto("/ru/teacher/games/new?type=jeopardy");
    await page.getByLabel("Название игры").fill("Своя игра: счёт");
    const questions = [
      { text: "2 + 2?", value: "100", options: ["3", "4"] },
      { text: "3 + 3?", value: "200", options: ["7", "6"] },
    ];
    for (const [i, q] of questions.entries()) {
      if (i > 0) await page.getByRole("button", { name: "Добавить вопрос" }).click();
      const item = page.locator("ol > li").nth(i);
      await item.getByLabel("Текст вопроса").fill(q.text);
      await item.getByLabel("Тема").fill("Математика");
      await item.getByLabel("Стоимость").selectOption(q.value);
      await item.getByLabel("Вариант A", { exact: true }).fill(q.options[0]);
      await item.getByLabel("Вариант B", { exact: true }).fill(q.options[1]);
      await item.getByLabel("Вариант A: Верный").uncheck();
      await item.getByLabel("Вариант B: Верный").check();
      for (const letter of ["D", "C"]) await item.getByRole("button", { name: `Убрать вариант ${letter}` }).click();
    }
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
    await expect(guest.getByText("Учитель выбирает вопрос…")).toBeVisible();
    await page.getByRole("button", { name: "Математика, 100" }).click();
    await expect(guest.getByText("Математика · 100")).toBeVisible();
    await guest.getByRole("radio", { name: /4/ }).click();
    await guest.getByRole("button", { name: "Ответить" }).click();
    await expect(guest.getByText("Верно! +100")).toBeVisible();

    await page.getByRole("button", { name: "К табло" }).click();
    await expect(page.getByRole("button", { name: "Математика, 100 (сыграно)" })).toBeDisabled();
    await page.getByRole("button", { name: "Математика, 200" }).click();
    await guest.getByRole("radio", { name: /7/ }).click();
    await guest.getByRole("button", { name: "Ответить" }).click();
    await expect(guest.getByText("Неверно: -200")).toBeVisible();
    await expect(guest.getByText("Баллы: -100")).toBeVisible();

    await page.getByRole("button", { name: "Показать итоги" }).click();
    await expect(page.getByRole("heading", { name: "Итоги игры" })).toBeVisible();
    await guest.context().close();
  });
});

test.describe("wheel of fortune (live)", () => {
  test.skip(!live, "Set E2E_API_URL to a running backend with the games module enabled");

  test("the wheel chooses one student; only they answer, the teacher can spin again", async ({ page, browser }) => {
    await signedInTeacher(page, "wheel");
    await page.goto("/ru/teacher/games/new?type=wheel");
    await expect(page.getByRole("heading", { name: "Новая игра: Колесо удачи" })).toBeVisible();
    await page.getByLabel("Название игры").fill("Колесо: столицы");
    await page.getByLabel("Текст вопроса").fill("Столица Казахстана?");
    for (const [letter, value] of [["A", "Астана"], ["B", "Алматы"], ["C", "Шымкент"], ["D", "Караганда"]]) {
      await page.getByLabel(`Вариант ${letter}`, { exact: true }).fill(value);
    }
    await page.getByLabel("Время на ответ").selectOption({ label: "Без таймера" });
    await page.getByRole("button", { name: "Сохранить", exact: true }).click();
    await expect(page).toHaveURL(/\/ru\/teacher\/games\/[0-9a-f-]{36}$/);
    await page.getByRole("button", { name: "Начать игру" }).click();
    await page.getByRole("button", { name: "Открыть комнату" }).click();
    await expect(page).toHaveURL(/\/ru\/teacher\/games\/rooms\/[0-9a-f-]{36}$/);
    const pin = (await page.locator("p.font-mono").first().innerText()).trim();

    const guests: Record<string, Page> = {};
    for (const name of ["Сова", "Ёж"]) {
      const guest = await (await browser.newContext()).newPage();
      await guest.goto(`/ru/play?pin=${pin}`);
      await guest.getByLabel("Ник").fill(name);
      await guest.getByRole("button", { name: "Войти" }).last().click();
      await expect(guest.getByText("Вы в игре!")).toBeVisible();
      guests[name] = guest;
    }

    await page.getByRole("button", { name: "Начать", exact: true }).click();
    const status = page.getByRole("status").filter({ hasText: "Колесо выбрало:" });
    await expect(status).toBeVisible();
    const first = (await status.innerText()).includes("Сова") ? "Сова" : "Ёж";
    const second = first === "Сова" ? "Ёж" : "Сова";
    await expect(guests[first].getByText("Колесо выбрало вас — отвечайте!")).toBeVisible();
    await expect(guests[second].getByText(`Отвечает ${first}`)).toBeVisible();
    await expect(guests[second].getByRole("button", { name: "Ответить" })).toHaveCount(0);

    // Выбранный «отошёл» — учитель крутит ещё раз, ход у другого.
    await page.getByRole("button", { name: "Крутить ещё раз" }).click();
    await expect(page.getByText(`Колесо выбрало: ${second}`)).toBeVisible();
    await expect(guests[second].getByText("Колесо выбрало вас — отвечайте!")).toBeVisible();
    await guests[second].getByRole("radio", { name: /Астана/ }).click();
    await guests[second].getByRole("button", { name: "Ответить" }).click();
    await expect(guests[second].getByText(/Верно! \+\d+/)).toBeVisible();
    await expect(guests[first].getByText(`Отвечал(а) ${second}`)).toBeVisible();
    await expect(page.getByRole("button", { name: "Крутить ещё раз" })).toHaveCount(0);
    for (const guest of Object.values(guests)) await guest.context().close();
  });
});

test.describe("quest (live)", () => {
  test.skip(!live, "Set E2E_API_URL to a running backend with the games module enabled");

  test("a student walks the stations, gets the hint after three mistakes and completes the quest", async ({ page, browser }) => {
    await signedInTeacher(page, "quest");
    await page.goto("/ru/teacher/games/new?type=quest");
    await expect(page.getByRole("heading", { name: "Новая игра: Квест" })).toBeVisible();
    await page.getByLabel("Название игры").fill("Квест: география");
    await page.getByLabel("Название пути").fill("Путешествие по Казахстану");
    await page.getByLabel("Задание станции 1", { exact: true }).fill("Столица Казахстана?");
    await page.getByLabel("Верные ответы станции 1 (через ;)").fill("Астана; Нур-Султан");
    await page.getByLabel("Подсказка станции 1 (после 3 ошибок, необязательно)").fill("Начинается на «А»");
    await page.getByLabel("Задание станции 2", { exact: true }).fill("Самое большое озеро в Казахстане?");
    await page.getByLabel("Верные ответы станции 2 (через ;)").fill("Балхаш");
    await page.getByRole("button", { name: "Убрать станцию 3" }).click();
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

    await expect(guest.getByText("Столица Казахстана?")).toBeVisible();
    for (let i = 0; i < 3; i++) {
      await guest.getByLabel("Ответ").fill("Алматы");
      await guest.getByRole("button", { name: "Проверить" }).click();
      await expect(guest.getByText("Неверно, попробуйте ещё")).toBeVisible();
    }
    await expect(guest.getByText("Подсказка: Начинается на «А»")).toBeVisible();
    await guest.getByLabel("Ответ").fill("астана");
    await guest.getByRole("button", { name: "Проверить" }).click();
    await expect(guest.getByText("Самое большое озеро в Казахстане?")).toBeVisible();
    await expect(page.getByText("станций: 1 из 2")).toBeVisible();

    await guest.getByLabel("Ответ").fill("Балхаш");
    await guest.getByRole("button", { name: "Проверить" }).click();
    // Единственный участник дошёл до конца — решение показывается сразу.
    await expect(guest.getByText(/Верно! \+\d+/)).toBeVisible();
    await expect(page.getByText("Станция 2: Самое большое озеро в Казахстане? — Балхаш")).toBeVisible();
    await guest.context().close();
  });
});

test.describe("game with AI (live)", () => {
  test.skip(!live, "Set E2E_API_URL to a running backend with the games module enabled");

  test("teacher makes a quest with AI for credits and opens it in the builder", async ({ page }) => {
    await signedInTeacher(page, "gameai");
    await page.goto("/ru/teacher/games");
    await page.getByRole("link", { name: "Составить с AI" }).click();
    await expect(page.getByRole("heading", { name: "Игра с AI" })).toBeVisible();
    await expect(page.getByTestId("credits")).toContainText("Стоимость игры: 3 кр.");
    await page.getByLabel("Вид игры").selectOption({ label: "Квест" });
    await page.getByLabel("Предмет").fill("География");
    await page.getByLabel("Класс").fill("5");
    await page.getByLabel("Вопросов (1–20)").fill("2");
    await page.getByLabel("Тема").fill("Реки Казахстана");
    await page.getByRole("button", { name: "Составить игру" }).click();

    await expect(page.getByRole("heading", { name: /Игра по теме «Реки Казахстана»/ })).toBeVisible({ timeout: 20_000 });
    await expect(page.getByText("Квест · Вопросов: 2")).toBeVisible();
    await page.getByRole("button", { name: "Открыть в конструкторе" }).click();
    await expect(page).toHaveURL(/\/ru\/teacher\/games\/[0-9a-f-]{36}$/);
    await expect(page.getByLabel("Задание станции 1", { exact: true })).toHaveCount(2); // два квеста, у каждого свои станции
    await expect(page.getByLabel("Задание станции 1", { exact: true }).first()).not.toHaveValue("");
  });
});

