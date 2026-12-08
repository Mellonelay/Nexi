import { expect, test } from '@playwright/test';

test('Options tabs support keyboard navigation, linked panels, and retained Trade input', async ({ page }) => {
  await page.goto('/dashboard/binary');
  const tablist = page.getByRole('tablist', { name: 'Options views' });
  const cases = [
    { name: 'Trade', id: 'trade' },
    { name: 'Active trades', id: 'active' },
    { name: 'History', id: 'history' },
  ] as const;
  const tabs = cases.map(({ name }) => tablist.getByRole('tab', { name }));
  const trade = tabs[0];

  await expect(tablist).toBeVisible();
  await expect(trade).toHaveAttribute('aria-selected', 'true');
  await expect(trade).toHaveAttribute('tabindex', '0');
  await expect(trade).toHaveAttribute('aria-controls', 'options-panel-trade');
  await expect(page.locator('#options-panel-trade')).toHaveAttribute('aria-labelledby', 'options-tab-trade');
  await expect(page.getByRole('tabpanel')).toHaveCount(1);
  await expect(page.locator('#options-panel-trade')).toBeVisible();

  const stake = page.getByRole('textbox', { name: 'Stake (USDT)' });
  await stake.fill('12.34');
  await trade.focus();
  await page.keyboard.press('ArrowLeft');
  await expect(tabs[2]).toBeFocused();
  await expect(tabs[2]).toHaveAttribute('aria-selected', 'true');
  await expect(page.locator('#options-panel-history')).toBeVisible();
  await expect(page.locator('#options-panel-trade')).toBeHidden();

  await page.keyboard.press('ArrowRight');
  await expect(trade).toBeFocused();
  await expect(trade).toHaveAttribute('aria-selected', 'true');
  await expect(stake).toHaveValue('12.34');
  await page.keyboard.press('ArrowRight');
  await expect(tabs[1]).toBeFocused();
  await expect(page.locator('#options-panel-active')).toBeVisible();
  await page.keyboard.press('End');
  await expect(tabs[2]).toBeFocused();
  await page.keyboard.press('Home');
  await expect(trade).toBeFocused();
  await expect(trade).toHaveCSS('outline-style', 'solid');
  await expect(page.getByRole('tabpanel')).toHaveCount(1);

  const chart = page.getByRole('region', { name: 'Interactive options price chart' });
  await expect(chart).toBeAttached();
  await tabs[2].click();
  await expect(tabs[2]).toHaveAttribute('aria-selected', 'true');
  await expect(page.locator('#options-panel-history')).toBeVisible();
  await expect(page.getByRole('tabpanel')).toHaveCount(1);
});
