import { expect, type Page } from '@playwright/test';

export async function finishPasswordLogin(page: Page) {
  const later = page.getByRole('button', { name: 'Ahora no', exact: true });
  await expect.poll(async () => new URL(page.url()).pathname !== '/login' || await later.isVisible()).toBe(true);
  if (await later.isVisible()) await later.click();
  await expect(page).not.toHaveURL(/\/login$/);
}
