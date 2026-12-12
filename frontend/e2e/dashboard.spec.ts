import { expect, test, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import path from "node:path";

const sampleCSV = path.resolve(process.cwd(), "../data/sample/datalog57.csv");

const backendURL = "http://127.0.0.1:8001";

const sampleFilename = "datalog57.csv";

function getFileInput(page: Page) {
  return page.getByLabel("Select a COBB Accessport CSV datalog");
}

function getUploadButton(page: Page) {
  return page.getByRole("button", {
    name: "Upload CSV",
  });
}

function getDatalogButton(page: Page, filename = sampleFilename) {
  return page.getByRole("button", {
    name: filename,
    exact: false,
  });
}

async function uploadSample(page: Page) {
  await getFileInput(page).setInputFiles(sampleCSV);

  await getUploadButton(page).click();

  await expect(page.getByText(/datalog uploaded successfully/i)).toBeVisible();

  await expect(getDatalogButton(page)).toBeVisible();
}

async function selectSample(page: Page) {
  await getDatalogButton(page).click();

  await expect(page.getByRole("table")).toBeVisible();
}

test.beforeEach(async ({ request, page }) => {
  const resetToken = process.env.ATA_E2E_RESET_TOKEN;

  if (!resetToken) {
    throw new Error("Missing E2E reset token.");
  }

  const response = await request.post(`${backendURL}/__e2e/reset`, {
    headers: {
      "X-E2E-Token": resetToken,
    },
  });

  expect(response.ok()).toBeTruthy();

  expect(await response.json()).toEqual({
    environment: "e2e",
    status: "reset",
  });

  await page.goto("/");
});

test("loads the application with an empty database", async ({ page }) => {
  await expect(
    page.getByRole("heading", {
      name: "Accessport Telemetry Analyzer",
    }),
  ).toBeVisible();

  await expect(page.getByText(/no datalogs/i)).toBeVisible();

  await expect(getUploadButton(page)).toBeDisabled();

  await expect(page.getByRole("table")).toHaveCount(0);
});

test("uploads a real CSV and displays telemetry and metrics", async ({
  page,
}) => {
  await uploadSample(page);

  await selectSample(page);

  await expect(
    page.getByRole("heading", {
      name: "Engine RPM",
    }),
  ).toBeVisible();

  await expect(
    page.getByRole("heading", {
      name: "Boost Pressure",
    }),
  ).toBeVisible();

  await expect(
    page.getByRole("columnheader", {
      name: "RPM",
      exact: true,
    }),
  ).toBeVisible();

  const fileCount = await getFileInput(page).evaluate(
    (element) => (element as HTMLInputElement).files?.length ?? 0,
  );

  expect(fileCount).toBe(0);
});

test("renders a telemetry chart and switches sensor channels", async ({
  page,
}) => {
  await uploadSample(page);

  await selectSample(page);

  const boostChart = page.getByRole("group", {
    name: /boost.*over time/i,
  });

  await expect(boostChart).toBeVisible();

  await expect(
    boostChart.locator("svg.recharts-surface").first(),
  ).toBeVisible();

  await page.getByLabel("Sensor channel").selectOption("rpm");

  const rpmChart = page.getByRole("group", {
    name: /rpm.*over time/i,
  });

  await expect(rpmChart).toBeVisible();

  await expect(rpmChart.locator("svg.recharts-surface").first()).toBeVisible();
});

test("paginates telemetry and changes the page size", async ({ page }) => {
  await uploadSample(page);

  await selectSample(page);

  await page.getByLabel(/rows per page/i).selectOption("25");

  const rows = page.locator("table tbody tr");

  await expect(rows).toHaveCount(25);

  await expect(page.getByText(/Showing 1-25 of/i)).toBeVisible();

  const nextButton = page.getByRole("button", {
    name: "Next",
    exact: true,
  });

  await expect(nextButton).toBeEnabled();

  await nextButton.click();

  await expect(page.getByText(/Showing 26-50 of/i)).toBeVisible();

  await page
    .getByRole("button", {
      name: "Previous",
      exact: true,
    })
    .click();

  await expect(page.getByText(/Showing 1-25 of/i)).toBeVisible();
});

test("persists uploaded datalogs after browser reload", async ({ page }) => {
  await uploadSample(page);

  await page.reload();

  await expect(getDatalogButton(page)).toBeVisible();

  await selectSample(page);

  await expect(
    page.getByRole("heading", {
      name: "Engine RPM",
    }),
  ).toBeVisible();
});

test("rejects an invalid CSV and retains the selected file", async ({
  page,
}) => {
  await getFileInput(page).setInputFiles({
    name: "invalid.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(""),
  });

  const responsePromise = page.waitForResponse(
    (response) =>
      response.url().endsWith("/api/logs/upload") &&
      response.request().method() === "POST",
  );

  await getUploadButton(page).click();

  const response = await responsePromise;

  expect([400, 422]).toContain(response.status());

  await expect(
    page.getByRole("alert").filter({
      hasText: /upload error/i,
    }),
  ).toBeVisible();

  const selectedFilename = await getFileInput(page).evaluate(
    (element) => (element as HTMLInputElement).files?.[0]?.name,
  );

  expect(selectedFilename).toBe("invalid.csv");

  await expect(getUploadButton(page)).toBeEnabled();

  await expect(page.getByText(/no datalogs/i)).toBeVisible();

  await expect(getDatalogButton(page, "invalid.csv")).toHaveCount(0);
});

test("deletes a datalog and persists the deletion", async ({ page }) => {
  await uploadSample(page);

  await selectSample(page);

  page.once("dialog", async (dialog) => {
    await dialog.accept();
  });

  await page
    .getByRole("button", {
      name: /delete datalog/i,
    })
    .click();

  await expect(getDatalogButton(page)).toHaveCount(0);

  await expect(page.getByRole("table")).toHaveCount(0);

  await page.reload();

  await expect(page.getByText(/no datalogs/i)).toBeVisible();

  await expect(getDatalogButton(page)).toHaveCount(0);
});

test("renders the dashboard without horizontal page overflow on mobile", async ({
  page,
}) => {
  await page.setViewportSize({
    width: 390,
    height: 844,
  });

  await uploadSample(page);

  await selectSample(page);

  await expect(
    page.getByRole("region", {
      name: "Scrollable telemetry data table",
    }),
  ).toBeVisible();

  await expect
    .poll(async () =>
      page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    )
    .toBe(true);
});

test("keeps mutation controls disabled during upload refresh", async ({
  page,
}) => {
  await uploadSample(page);

  await selectSample(page);

  await getFileInput(page).setInputFiles({
    name: "second.csv",
    mimeType: "text/csv",
    buffer: readFileSync(sampleCSV),
  });

  let releaseRefresh!: () => void;

  const refreshGate = new Promise<void>((resolve) => {
    releaseRefresh = resolve;
  });

  let refreshStarted = false;

  await page.route("**/api/logs", async (route) => {
    if (route.request().method() !== "GET") {
      await route.continue();
      return;
    }

    refreshStarted = true;

    await refreshGate;

    await route.continue();
  });

  try {
    await getUploadButton(page).click();

    await expect.poll(() => refreshStarted).toBe(true);

    await expect(getFileInput(page)).toBeDisabled();

    await expect(getUploadButton(page)).toBeDisabled();

    await expect(
      page.getByRole("button", {
        name: /delete datalog/i,
      }),
    ).toBeDisabled();
  } finally {
    releaseRefresh();
  }

  await expect(getDatalogButton(page, "second.csv")).toBeVisible();

  await expect(getFileInput(page)).toBeEnabled();

  await expect(
    page.getByRole("button", {
      name: /delete datalog/i,
    }),
  ).toBeEnabled();
});
