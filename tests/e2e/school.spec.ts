import { expect, test } from "@playwright/test";
import { signedInTeacher } from "./helpers";

const live = !!process.env.E2E_API_URL;

/** Синтетический БИН с верной контрольной цифрой. */
function newBin(): string {
  for (;;) {
    const d = Array.from({ length: 11 }, () => Math.floor(Math.random() * 10));
    const sum = (first: number) => d.reduce((s, x, i) => s + x * (((first - 1 + i) % 11) + 1), 0) % 11;
    const check = sum(1) === 10 ? sum(3) : sum(1);
    if (check !== 10) return d.join("") + check;
  }
}

test("school page asks to sign in and keeps the invitation code", async ({ page }) => {
  await page.goto("/ru/teacher/school?code=ABCDE-FGHJK");
  await expect(page).toHaveURL(/\/ru\/login\?next=.*school.*code/);
});

test("student join page keeps the class code and the student cabinet asks to sign in", async ({ page }) => {
  await page.goto("/ru/join?code=ABCDE-FGHJK");
  await expect(page.getByRole("heading", { name: "Вступить в класс", level: 1 })).toBeVisible();
  await expect(page.getByTestId("class-code")).toHaveValue("ABCDE-FGHJK");
  await page.goto("/ru/student");
  await expect(page).toHaveURL(/\/ru\/login\?next=.*student/);
});

test("school timetable asks to sign in", async ({ page }) => {
  await page.goto("/ru/teacher/school/00000000-0000-0000-0000-000000000001/schedule");
  await expect(page).toHaveURL(/\/ru\/login\?next=.*schedule/);
});

test("school analytics asks to sign in", async ({ page }) => {
  await page.goto("/ru/teacher/school/00000000-0000-0000-0000-000000000001/analytics");
  await expect(page).toHaveURL(/\/ru\/login\?next=.*analytics/);
});

test("school assignments ask to sign in", async ({ page }) => {
  await page.goto("/ru/teacher/school/00000000-0000-0000-0000-000000000001/assignments");
  await expect(page).toHaveURL(/\/ru\/login\?next=.*assignments/);
});

test("student assignment asks to sign in", async ({ page }) => {
  await page.goto("/ru/student/assignments/00000000-0000-0000-0000-000000000001");
  await expect(page).toHaveURL(/\/ru\/login\?next=.*student.*assignments/);
});

test.describe("my school (live)", () => {
  test.skip(!live, "Set E2E_API_URL to a running backend with organizations enabled");

  test("teacher sees a clear error for a wrong code and submits a school request", async ({ page }) => {
    await signedInTeacher(page, "school");
    await page.goto("/ru/teacher/school?code=ABCDE-FGHJK");
    await expect(page.getByRole("heading", { name: "Моя школа", level: 1 })).toBeVisible();
    await expect(page.getByTestId("join-code")).toHaveValue("ABCDE-FGHJK");
    await page.getByRole("button", { name: "Проверить код" }).click();
    await expect(page.getByText("Код неверный, уже использован, отозван или истёк.")).toBeVisible();

    await page.getByLabel("Официальное название").fill("Тестовая школа-лицей");
    await page.getByLabel("БИН", { exact: true }).fill("123456789012");
    await page.getByLabel("Юридический адрес").fill("г. Астана, ул. Тестовая, 1");
    await page.getByRole("button", { name: "Отправить заявку" }).click();
    await expect(page.getByText(/Проверьте БИН/)).toBeVisible();

    await page.getByLabel("БИН", { exact: true }).fill(newBin());
    await page.getByRole("button", { name: "Отправить заявку" }).click();
    await expect(page.getByTestId("org-requests")).toContainText("На проверке");
    await expect(page.getByRole("button", { name: "Отправить заявку" })).toHaveCount(0); // вторая заявка не нужна
  });
});
