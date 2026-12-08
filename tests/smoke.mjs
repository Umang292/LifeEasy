import { chromium } from "@playwright/test";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  channel:
    process.env.BROWSER_CHANNEL === "bundled"
      ? undefined
      : process.env.BROWSER_CHANNEL || "msedge",
  headless: true,
});
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } }),
  errors = [];
page.on("pageerror", (e) => errors.push(e.message));
const base = process.env.TEST_URL || "http://127.0.0.1:4301";
async function role(id) {
  await page.getByLabel("Demo workspace").selectOption(id);
  await page.waitForFunction(
    (x) =>
      document.querySelector('select[aria-label="Demo workspace"]')?.value ===
      x,
    id,
  );
  await page.waitForTimeout(200);
}
const booking = () =>
  page
    .getByRole("button", {
      name: /Open Ceiling fan repair|Confirmed Ceiling fan repair|Billed Ceiling fan repair/,
    })
    .first()
    .click();
try {
  await page.goto(base);
  await page.getByRole("heading", { name: "Explore services" }).waitFor();
  await page.getByRole("button", { name: "Electrical", exact: true }).click();
  await page
    .getByLabel("Visit or pickup address")
    .fill("23 Test Lane, Sector 62");
  await page.getByRole("button", { name: "Request responses" }).click();
  await page.getByText("Waiting for professionals to respond.").waitFor();
  await role("ravi");
  await booking();
  await page.getByRole("button", { name: "Send offer" }).click();
  await page.getByText("₹180 minimum visit").waitFor();
  await role("customer");
  await page.getByRole("button", { name: "My bookings" }).click();
  await booking();
  await page.getByRole("button", { name: "Choose Ravi" }).click();
  await page.getByText("Assigned professional").waitFor();
  await role("ravi");
  await booking();
  for (let name of [
    "Mark on the way",
    "Mark arrived",
    "Mark working",
    "Finish work and issue bill",
  ])
    await page.getByRole("button", { name, exact: true }).click();
  await role("customer");
  await page.getByRole("button", { name: "My bookings" }).click();
  await booking();
  await page.getByRole("button", { name: /Simulate payment/ }).click();
  await page.getByText("Payment received").waitFor();
  await role("owner");
  await page
    .getByPlaceholder("Completed transfer reference")
    .fill("DEMO-TRANSFER-001");
  await page.getByRole("button", { name: "Record settlement" }).click();
  await page.getByText("DEMO-TRANSFER-001").waitFor();
  await role("customer");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("heading", { name: "Explore services" }).waitFor();
  assert(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );
  assert.deepEqual(errors, []);
  console.log(
    "PASS: customer request → offer → booking → visit → payment → owner settlement; mobile layout.",
  );
} finally {
  await browser.close();
}
