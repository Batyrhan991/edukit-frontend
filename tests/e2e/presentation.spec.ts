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
  const email = `e2e-pres-${Date.now()}-${test.info().project.name}@school.test`;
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

test("presentation page asks to sign in", async ({ page }) => {
  await page.goto("/ru/teacher/presentation");
  await expect(page).toHaveURL(/\/ru\/login/);
});

test.describe("presentation generator (live, sample AI)", () => {
  test.skip(!live, "Set E2E_API_URL to a running backend with ai.generators enabled");

  test("teacher creates a presentation, flips slides and saves it", async ({ page }) => {
    await signedInTeacher(page);
    await page.goto("/ru/teacher/tools");
    await page.getByRole("link", { name: "Создать презентацию" }).click();
    await expect(page).toHaveURL(/\/ru\/teacher\/presentation$/);
    await expect(page.getByTestId("credits")).toContainText("Стоимость презентации: 3");

    await page.getByLabel("Предмет").fill("Русская литература");
    await page.getByLabel("Класс", { exact: true }).fill("7");
    await page.getByLabel("Тема").fill("Рассказ «Телеграмма»");
    await page.getByLabel("Число слайдов (5–20)").fill("6");
    await page.getByLabel("Оформление").selectOption("bright");
    await page.getByRole("button", { name: "Составить презентацию" }).click();

    const viewer = page.getByTestId("presentation-viewer");
    await expect(viewer).toBeVisible({ timeout: 20_000 });
    await expect(viewer.getByText("Слайд 1 из 6").first()).toBeVisible();
    await expect(viewer.getByRole("navigation").getByRole("button")).toHaveCount(6);
    await viewer.getByRole("button", { name: "Следующий слайд" }).click();
    await expect(viewer.getByText("Слайд 2 из 6").first()).toBeVisible();
    await expect(viewer.getByTestId("speaker-notes")).toContainText("Заметки докладчика");
    await expect(page.getByTestId("credits")).toContainText("Кредиты: 27");

    await page.getByRole("button", { name: "Сохранить в мои документы" }).click();
    await expect(page.getByText("Презентация сохранена.")).toBeVisible();
    await page.getByRole("link", { name: "Открыть презентацию" }).click();

    // Редактор слайдов: изменить заголовок титульного слайда, сохранить и увидеть правку после перезагрузки.
    const editor = page.getByTestId("presentation-editor");
    await expect(editor).toBeVisible();
    await expect(editor.getByTestId("editor-thumbnail")).toHaveCount(6);
    await expect(editor.getByTestId("slide-canvas").locator("canvas").first()).toBeVisible();
    await editor.getByTestId("element-list").getByRole("button", { name: /^Заголовок:/ }).click();
    await editor.getByLabel("Текст", { exact: true }).fill("Мой заголовок");
    await expect(editor.getByTestId("save-state")).toHaveText("Есть несохранённые изменения");
    await editor.getByRole("button", { name: "Сохранить", exact: true }).click();
    await expect(editor.getByTestId("save-state")).toHaveText("Сохранено");

    // Картинка с открытой лицензией: поиск, выбор, обязательная подпись автора и лицензии, сохранение.
    await editor.getByRole("button", { name: "Картинка", exact: true }).click();
    const picker = page.getByTestId("image-picker");
    await expect(picker).toBeVisible();
    await picker.getByLabel(/Что ищем/).fill("books");
    await picker.getByRole("button", { name: "Найти" }).click();
    await expect(picker.getByTestId("image-result")).toHaveCount(6);
    await picker.getByTestId("image-result").first().click();
    await expect(picker).toBeHidden();
    await expect(editor.getByTestId("image-credit")).toContainText("EduKit · CC BY 4.0 · Wikimedia Commons");
    await expect(editor.getByTestId("element-list").getByRole("button", { name: /^Картинка: EduKit/ })).toBeVisible();
    await editor.getByRole("button", { name: "Сохранить", exact: true }).click();
    await expect(editor.getByTestId("save-state")).toHaveText("Сохранено");

    // Скачивание сохранённой версии: PowerPoint и PDF.
    const downloads = editor.getByTestId("presentation-downloads");
    const [pptx] = await Promise.all([page.waitForEvent("download"), downloads.getByRole("link", { name: "Скачать PowerPoint" }).click()]);
    expect(pptx.suggestedFilename()).toMatch(/\.pptx$/);
    const [pdf] = await Promise.all([page.waitForEvent("download"), downloads.getByRole("link", { name: "Скачать PDF" }).click()]);
    expect(pdf.suggestedFilename()).toMatch(/\.pdf$/);
    await page.reload();
    await page.getByTestId("element-list").getByRole("button", { name: /^Заголовок: Мой заголовок/ }).click();
    await expect(page.getByLabel("Текст", { exact: true })).toHaveValue("Мой заголовок");
    // Публикация в общей библиотеке: сразу в каталоге, затем копия себе.
    await editor.getByTestId("publish").getByRole("button", { name: "Опубликовать в общей библиотеке" }).click();
    await editor.getByLabel("Описание (необязательно)").fill("Для 7 класса");
    await editor.getByRole("button", { name: "Опубликовать", exact: true }).click();
    await expect(editor.getByText("Опубликовано в общей библиотеке.")).toBeVisible();
    await editor.getByRole("link", { name: "Открыть в библиотеке" }).click();
    const item = page.getByTestId("library-item");
    await expect(item.getByText("Автор: Тест Учитель")).toBeVisible();
    await expect(item.getByTestId("presentation-viewer")).toBeVisible();
    await item.getByRole("button", { name: "Скопировать себе" }).click();
    await expect(item.getByText("Скопировано в «Мои документы».")).toBeVisible();
    await page.goto("/ru/teacher/library");
    await expect(page.getByTestId("my-publications").getByTestId("publication-status").first()).toHaveText("Опубликовано");
    await expect(page.getByTestId("library-catalog")).toContainText("Для 7 класса");

    await page.goto("/ru/teacher/documents?kind=presentation");
    await expect(page.getByRole("link", { name: /\[Учебный пример\] Презентация/ }).first()).toBeVisible();
    await expect(page.getByRole("link", { name: /\(из библиотеки\)/ })).toBeVisible(); // копия из общей библиотеки
  });
});
