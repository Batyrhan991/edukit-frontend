import { expect, test } from "@playwright/test";
import { signedInTeacher } from "./helpers";

const live = !!process.env.E2E_API_URL;

test("student pages and teacher assignments ask to sign in", async ({ page }) => {
  for (const path of ["/ru/student", "/ru/student/games", "/ru/student/character", "/ru/teacher/assignments", "/ru/student/assignments/00000000-0000-0000-0000-000000000001"]) {
    await page.goto(path);
    await expect(page).toHaveURL((url) => url.pathname === "/ru/login" && url.searchParams.get("next") === path);
  }
});

test("registration asks for a role and keeps the student link", async ({ page }) => {
  await page.goto("/ru/register");
  await page.getByRole("button", { name: "Создать аккаунт" }).click();
  await expect(page.locator("#role-error")).toBeVisible();
  await page.goto("/ru/register?role=student&next=%2Fru%2Fjoin%3Fcode%3DABCDEFGH");
  await expect(page.getByLabel("Я ученик")).toBeChecked();
});

test.describe("assignment by code (live)", () => {
  test.skip(!live, "Set E2E_API_URL to a running backend with assignments enabled");

  test("teacher creates an assignment and gets a code and a link", async ({ page }) => {
    await signedInTeacher(page, "assign");
    await page.goto("/ru/teacher/assignments");
    await page.getByLabel("Предмет").fill("Математика");
    await page.getByLabel("Название").fill("Дроби");
    await page.getByRole("button", { name: "Создать задание" }).click();
    await expect(page.getByTestId("assignment-code")).toHaveText(/^[A-Z2-9]{4}-[A-Z2-9]{4}$/);
    await expect(page.getByRole("img", { name: "QR-код задания" })).toBeVisible();
  });
});
