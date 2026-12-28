import { expect, test } from '@playwright/test';
import { frameMessageType } from '../../src/web/demo/contract.ts';

const demo = '/remakelive-studio/demo/';

test('the fresh demo follows the OS with the RemakeLive Studio palette and embedded brand font', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto(`${demo}?scenario=settings&locale=en`);
  const root = page.locator('html');
  const theme = page.getByRole('combobox', { name: 'Theme', exact: true });
  await expect(root).toHaveAttribute('data-appearance', 'tiktoolsDark');
  await expect(theme).toContainText('RemakeLive Studio dark');
  expect(await page.evaluate(async () => {
    const faces = await document.fonts.load('500 13px "Public Sans"');
    return faces.some(face => face.status === 'loaded');
  })).toBe(true);
  await page.emulateMedia({ colorScheme: 'light' });
  await expect(root).toHaveAttribute('data-appearance', 'tiktoolsLight');
  await expect(root).toHaveAttribute('data-theme', 'light');
  await expect(theme).toContainText('RemakeLive Studio light');
});

test('standalone settings persist a chosen theme and an explicit System choice follows the OS', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto(`${demo}?scenario=settings&locale=en`);
  const root = page.locator('html');
  const theme = page.getByRole('combobox', { name: 'Theme', exact: true });
  await theme.click();
  await page.getByRole('option', { name: 'RemakeLive Studio dark', exact: true }).click();
  await page.reload();
  await expect(root).toHaveAttribute('data-appearance', 'tiktoolsDark');
  await theme.click();
  await page.getByRole('option', { name: 'System', exact: true }).click();
  await expect(root).toHaveAttribute('data-theme', 'light');
  await page.emulateMedia({ colorScheme: 'dark' });
  await expect(root).toHaveAttribute('data-theme', 'dark');
});

test('a framed demo changes branded palette with its host without saving a preference', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await page.route('**/theme-test-parent.html', route => route.fulfill({
    contentType: 'text/html',
    body: `<iframe title="Demo" src="${demo}?scenario=settings&locale=en&framed=1"></iframe>`,
  }));
  await page.goto('/theme-test-parent.html');
  const frame = page.frameLocator('iframe');
  const root = frame.locator('html');
  await expect(root).toHaveAttribute('data-appearance', 'tiktoolsLight');
  await expect(frame.getByTestId('demo-metrics')).not.toBeEmpty();
  const theme = frame.getByRole('combobox', { name: 'Theme', exact: true });
  await theme.click();
  await frame.getByRole('option', { name: 'Emerald', exact: true }).click();
  await page.emulateMedia({ colorScheme: 'dark' });
  await root.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  await expect(root).toHaveAttribute('data-appearance', 'emerald');
  await page.locator('iframe').evaluate((element, type) => {
    if (!(element instanceof HTMLIFrameElement) || !element.contentWindow) return;
    const instance = new URL(element.contentWindow.location.href).searchParams.get('instance');
    element.contentWindow.postMessage({ type, instance, action: 'theme', value: 'dark' }, location.origin);
  }, frameMessageType.command);
  await expect(root).toHaveAttribute('data-appearance', 'tiktoolsDark');
  const saved = await frame.locator('body').evaluate(() => {
    const instance = new URLSearchParams(location.search).get('instance');
    return localStorage.getItem(`tiktools.demo.${instance}.tiktools-appearance-v1`);
  });
  expect(saved).toContain('"preset":"emerald"');
});
