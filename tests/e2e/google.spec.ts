import { expect, test, type Locator, type Page } from "@playwright/test";
import { signedInTeacher } from "./helpers";

// E2E_GOOGLE=1 — API запущен с тестовым (не настоящим) ключом Google. Настоящую страницу Google не открываем:
// адрес кнопки запрашивается без перехода по перенаправлению (cookie браузера общие), проверяется адрес Google.
const google = !!process.env.E2E_GOOGLE;

/** Запрос по ссылке-кнопке в контексте браузера (cookie сохраняются), без перехода на сам Google. */
async function googleAddress(page: Page, link: Locator): Promise<URL> {
  const href = await link.getAttribute("href");
  expect(href).not.toBeNull();
  const response = await page.request.get(href!, { maxRedirects: 0 });
  expect(response.status()).toBe(302);
  const location = new URL(response.headers()["location"]);
  expect(location.origin).toBe("https://accounts.google.com");
  return location;
}

/** Учитель с паролем: регистрация → подтверждение → вход. */
test.describe("sign-in with Google: messages and steps", () => {
  test("error from the Google return is shown on the login page", async ({ page }) => {
    await page.goto("/ru/login?error=google_conflict");
    await expect(page.locator("[data-state=error]")).toContainText("уже связана с другим аккаунтом Google");

    await page.goto("/en/login?error=google_cancelled");
    await expect(page.locator("[data-state=error]")).toContainText("Google sign-in was cancelled");
  });

  test("existing account is asked to sign in with password and connect Google", async ({ page }) => {
    await page.goto("/ru/login?error=google_link_required");
    await expect(page.locator("[data-state=error]")).toContainText("подключите Google в разделе «Безопасность»");
  });

  test("unknown error value is ignored", async ({ page }) => {
    await page.goto("/ru/login?error=<b>hacked</b>");
    await expect(page.getByLabel("Почта или логин")).toBeVisible();
    await expect(page.locator("[data-state=error]")).toHaveCount(0);
  });

  test("return with step=mfa opens the code step", async ({ page }) => {
    await page.goto("/ru/login?step=mfa");
    await expect(page.getByText("Подтверждение входа")).toBeVisible();
    await expect(page.getByLabel("Код из приложения")).toBeVisible();
  });

  test("Google button is hidden when the server has no Google key", async ({ page }) => {
    test.skip(google, "API is configured with a Google key");
    const providers = await page.request.get("/api/v1/auth/providers");
    test.skip(providers.ok() && (await providers.json()).google === true, "This API has a Google key (user-secrets)");
    await page.goto("/ru/login");
    await expect(page.getByLabel("Почта или логин")).toBeVisible();
    await expect(page.getByRole("link", { name: "Войти через Google" })).toHaveCount(0);
  });
});

test.describe("sign-in with Google (live, test key)", () => {
  test.skip(!google, "Set E2E_GOOGLE=1 and E2E_API_URL to an API started with Auth__Google__ClientId");

  test("button leads to Google with PKCE, state and the site callback", async ({ page, baseURL }) => {
    await page.goto("/ru/login?next=/ru/settings/sessions");
    await page.getByRole("checkbox", { name: "Запомнить меня" }).click();
    const button = page.getByRole("link", { name: "Войти через Google" });
    await expect(button).toHaveAttribute("href", /remember=true/);
    await expect(button).toHaveAttribute("href", /next=%2Fru%2Fsettings%2Fsessions/);
    const url = await googleAddress(page, button);

    expect(url).not.toBeNull();
    expect(url!.pathname).toBe("/o/oauth2/v2/auth");
    expect(url!.searchParams.get("redirect_uri")).toBe(`${baseURL}/api/v1/auth/google/callback`);
    expect(url!.searchParams.get("response_type")).toBe("code");
    expect(url!.searchParams.get("code_challenge_method")).toBe("S256");
    expect(url!.searchParams.get("code_challenge")).toMatch(/^[\w-]{43}$/);
    expect(url!.searchParams.get("state")).toMatch(/^[\w-]{43}$/);
    expect(url!.searchParams.get("nonce")).toMatch(/^[\w-]{43}$/);
    expect(url!.searchParams.get("hl")).toBe("ru");
    // Ни секрета, ни адреса возврата на странице в адресе Google нет.
    expect(url!.toString()).not.toContain("secret");
    expect(url!.toString()).not.toContain("settings");

    // Пользователь нажал «Отмена» на странице Google.
    await page.goto(`/api/v1/auth/google/callback?error=access_denied&state=${url!.searchParams.get("state")}`);
    await expect(page).toHaveURL(/\/ru\/login\?error=google_cancelled$/);
    await expect(page.locator("[data-state=error]")).toContainText("Вход через Google отменён");
  });

  test("return without the browser's own state is refused", async ({ page }) => {
    await page.goto("/api/v1/auth/google/callback?code=stolen&state=forged");
    await expect(page).toHaveURL(/\/ru\/login\?error=google_failed$/);
    await expect(page.locator("[data-state=error]")).toContainText("Не удалось войти через Google");
    await page.goto("/ru/teacher");
    await expect(page).toHaveURL(/\/ru\/login/);
  });

  test("registration page offers Google too", async ({ page }) => {
    await page.goto("/kk/register");
    await expect(page.getByRole("link", { name: "Google арқылы тіркелу" })).toBeVisible();
  });

  test("teacher connects Google from Security: leads to Google, cancel is reported", async ({ page }) => {
    await signedInTeacher(page, "google");

    await page.goto("/ru/settings/security");
    await expect(page.getByRole("heading", { name: "Вход через Google" })).toBeVisible();
    await expect(page.getByText("Google не подключён")).toBeVisible();
    const url = await googleAddress(page, page.getByRole("link", { name: "Подключить Google" }));
    expect(url!.searchParams.get("code_challenge_method")).toBe("S256");

    await page.goto(`/api/v1/auth/google/callback?error=access_denied&state=${url!.searchParams.get("state")}`);
    await expect(page).toHaveURL(/\/ru\/settings\/security\?google=google_cancelled$/);
    await expect(page.locator("[data-state=error]")).toContainText("Подключение Google отменено");
    await expect(page.getByText("Google не подключён")).toBeVisible();
  });
});
