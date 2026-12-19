import { expect, test } from "@playwright/test";

test("Options tabs keep the real chart and Trade state while Active moves first on a phone", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 640 });
  await page.addInitScript(() => {
    const provider = {
      isMetaMask: true,
      request: async ({ method }: { method: string }) => {
        if (method === "eth_requestAccounts" || method === "eth_accounts")
          return ["0x0000000000000000000000000000000000000001"];
        if (method === "eth_chainId") return "0x1";
        if (method === "personal_sign" || method === "eth_sign")
          return "0x" + "1".repeat(130);
        return null;
      },
      on: () => undefined,
      removeListener: () => undefined,
    };
    Object.defineProperty(window, "ethereum", { configurable: true, value: provider });
  });
  await page.route("**/auth/wallet/challenge", (route) => route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({
      message: "NEXI test challenge", nonce: "nonce-1", domain: "localhost",
      uri: "http://localhost", chainId: 1, issuedAt: new Date().toISOString(),
      expirationTime: new Date(Date.now() + 60_000).toISOString(),
    }),
  }));
  await page.route("**/auth/wallet/verify", (route) => route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({
      access_token: "eyJhbGciOiJub25lIn0.eyJzdWIiOiJ1c2VyLTEifQ.sig",
      profile: { id: "user-1", walletAddress: "0x0000000000000000000000000000000000000001" },
    }),
  }));
  await page.route("**/auth/me", (route) => route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({
      id: "user-1", walletAddress: "0x0000000000000000000000000000000000000001",
      kycStatus: "NOT_SUBMITTED",
    }),
  }));
  await page.route("**/auth/preferences", (route) => route.fulfill({
    status: 200, contentType: "application/json", body: JSON.stringify({ tradingSettings: {} }),
  }));
  const position = {
    id: "01234567-1234-4321-8070-00000000abcd", userId: "user-1", pair: "ETH/USDT", symbol: "ETH/USDT",
    side: "CALL", stake: "10", durationSeconds: 60, configurationVersion: 4,
    state: "ACTIVE", entryPrice: "3200", openedAt: new Date().toISOString(),
    expiresAt: new Date(Date.now() + 55_000).toISOString(),
    acceptedTerms: {
      pair: "ETH/USDT", durationSeconds: 60, configurationVersion: 4,
      payoutRate: "0.80", minStake: "1", maxStake: "100", settlementDelaySeconds: 12,
    },
  };
  const firstReadPosition = { ...position, acceptedTerms: undefined };
  let currentReadbacks = 0;
  await page.route("**/binary/positions/current**", (route) => {
    currentReadbacks += 1;
    return route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify([currentReadbacks === 1 ? firstReadPosition : position]),
    });
  });
  await page.route("**/binary/positions/history**", (route) => route.fulfill({
    status: 200, contentType: "application/json", body: JSON.stringify([]),
  }));
  await page.route("**/binary/config", (route) => route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({
      durations: [30, 60, 180, 280, 420],
      configurations: [{
        pair: "ETH/USDT", durationSeconds: 60, version: 4,
        payoutRate: "0.80", minStake: "1", maxStake: "100", enabled: true,
      }],
    }),
  }));
  await page.route("**/wallet/overview**", (route) => route.fulfill({
    status: 200, contentType: "application/json", body: JSON.stringify({ accounts: [] }),
  }));

  await page.goto("/dashboard/binary", { waitUntil: "domcontentloaded" });
  await page.getByRole("button", { name: /connect wallet/i }).first().click();
  await page.getByRole("button", { name: /metamask/i }).click();

  const list = page.getByRole("tablist", { name: "Options views" });
  const trade = list.getByRole("tab", { name: "Trade" });
  const active = list.getByRole("tab", { name: "Active", exact: true });
  const history = list.getByRole("tab", { name: "History" });
  const activePanel = page.locator("#options-panel-active");
  const chart = page.getByTestId("options-chart-frame");
  const canvas = chart.locator("canvas").first();
  await expect(list).toBeVisible();
  for (const [tab, panel] of [[trade, "#options-panel-trade"], [active, "#options-panel-active"], [history, "#options-panel-history"]] as const) {
    await expect(tab).toHaveAttribute("aria-controls", panel.slice(1));
    await expect(page.locator(panel)).toHaveAttribute("aria-labelledby", await tab.getAttribute("id") ?? "");
  }
  await expect(canvas).toBeAttached();
  await canvas.evaluate((el) => {
    (window as Window & { __optionsChartSurface?: Element }).__optionsChartSurface = el;
  });
  const sameCanvas = async () => expect.poll(() => page.evaluate(() => {
    const original = (window as Window & { __optionsChartSurface?: Element }).__optionsChartSurface;
    const current = document.querySelector('[data-testid="options-chart-frame"] canvas');
    return Boolean(original && original.isConnected && original === current);
  })).toBe(true);
  const stake = page.getByRole("textbox", { name: "Stake in USDT" });
  await stake.fill("12.34");

  await trade.focus();
  await page.keyboard.press("ArrowLeft");
  await expect(history).toBeFocused(); // Left wraps from Trade to History.
  await expect(history).toHaveAttribute("aria-selected", "true");
  await sameCanvas();
  await page.keyboard.press("End");
  await expect(history).toBeFocused();
  await page.keyboard.press("Home");
  await expect(trade).toBeFocused();
  await expect(trade).toHaveAttribute("aria-selected", "true");
  const focusRing = await trade.evaluate((el) => {
    const style = getComputedStyle(el);
    return style.outlineStyle !== "none" && style.outlineWidth !== "0px";
  });
  expect(focusRing).toBe(true);

  await page.keyboard.press("ArrowRight");
  await expect(active).toBeFocused();
  await expect(activePanel).toBeVisible();
  await expect(page.getByTestId("options-live-status-card")).toBeVisible();
  expect(currentReadbacks).toBeGreaterThanOrEqual(2); // Missing first REST terms reconciles from the authenticated readback.
  const cardBeforeChart = await page.evaluate(() => {
    const card = document.querySelector('[data-testid="options-live-status-card"]');
    const chartFrame = document.querySelector('[data-testid="options-chart-frame"]');
    return Boolean(card && chartFrame &&
      card.compareDocumentPosition(chartFrame) & Node.DOCUMENT_POSITION_FOLLOWING &&
      card.getBoundingClientRect().top < chartFrame.getBoundingClientRect().top);
  });
  expect(cardBeforeChart).toBe(true);
  await sameCanvas();

  await page.keyboard.press("ArrowRight");
  await expect(history).toBeFocused();
  await sameCanvas();
  await page.keyboard.press("ArrowRight");
  await expect(trade).toBeFocused(); // Right wraps History to Trade.
  await expect(page.locator("#options-panel-trade")).toBeVisible();
  await expect(stake).toHaveValue("12.34");
  await sameCanvas();

  await active.click(); // Pointer activation remains available.
  await expect(active).toHaveAttribute("aria-selected", "true");
  await expect(activePanel).toBeVisible();
  const card = activePanel.getByTestId("options-live-status-card");
  await card.getByText("Trade details", { exact: true }).click();
  await expect(card.getByText("01234567…abcd", { exact: true })).toBeVisible();
  const full = card.getByText("01234567-1234-4321-8070-00000000abcd", { exact: true });
  await expect(full).toBeHidden();
  await card.getByText("Full position ID", { exact: true }).click();
  await expect(full).toBeVisible();
  await card.getByRole("button", { name: "View chart" }).click();
  await expect(page.getByRole("region", { name: "Options market", exact: true })).toBeFocused();
  await sameCanvas();
});
