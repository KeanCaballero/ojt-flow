import { expect, test } from '@playwright/test';

test.describe('M1 Foundation Mobile & Desktop Smoke Suite', () => {
  test('renders Landing page with zero console/page errors, zero horizontal overflow, and working Shift Card sandbox', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        errors.push(msg.text());
      }
    });

    await page.goto('/');
    await expect(
      page.getByRole('heading', { name: /every internship hour, documented cleanly\./i }),
    ).toBeVisible();

    const hasOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(hasOverflow).toBe(false);

    // Interactive Shift Card sandbox + 3-tab showcase
    const timeInBtn = page.getByRole('button', { name: /^time in$/i });
    await expect(timeInBtn).toBeVisible();
    await timeInBtn.click();
    await expect(page.getByRole('button', { name: /^time out$/i })).toBeVisible();
    await expect(page.getByText(/clocked in/i).first()).toBeVisible();

    await page.getByRole('button', { name: /^time out$/i }).click();
    await expect(page.getByText(/shift wrapped/i).first()).toBeVisible();

    await page.getByRole('tab', { name: /accomplishment journal/i }).click();
    await expect(page.getByText(/refactored dtr export query/i)).toBeVisible();

    await page.getByRole('tab', { name: /philippine dtr/i }).click();
    await expect(page.getByRole('heading', { name: /daily time record · dec 16–31/i })).toBeVisible();

    expect(errors).toEqual([]);
  });

  test('renders Auth & Legal routes cleanly and validates empty login inline', async ({ page }) => {
    await page.goto('/auth/login');
    await expect(page.getByRole('heading', { name: /sign in/i })).toBeVisible();
    await page.getByRole('button', { name: /sign in/i }).click();
    await expect(page.getByText(/valid email/i)).toBeVisible();

    await page.goto('/auth/register');
    await expect(page.getByRole('heading', { name: /create your account/i })).toBeVisible();
    await expect(page.getByRole('link', { name: /privacy policy/i })).toHaveAttribute(
      'href',
      '/privacy',
    );
    await expect(page.getByRole('link', { name: /terms of use/i })).toHaveAttribute(
      'href',
      '/terms',
    );

    await page.goto('/auth/forgot-password');
    await expect(page.getByRole('heading', { name: /reset your password/i })).toBeVisible();

    await page.goto('/auth/reset-password');
    await expect(page.getByRole('heading', { name: /set a new password/i })).toBeVisible();

    await page.goto('/privacy');
    await expect(page.getByRole('heading', { name: /privacy policy/i })).toBeVisible();

    await page.goto('/terms');
    await expect(page.getByRole('heading', { name: /terms of use/i })).toBeVisible();
  });

  test('redirects unauthenticated /app visits to /auth/login', async ({ page }) => {
    await page.goto('/app');
    await expect(page).toHaveURL(/\/auth\/login/);
  });

  test('serves valid PWA webmanifest with standalone display', async ({ request }) => {
    const response = await request.get('/manifest.webmanifest');
    expect(response.status()).toBe(200);
    const manifest = (await response.json()) as {
      name: string;
      short_name: string;
      display: string;
      icons: Array<{ src: string; sizes: string }>;
    };
    expect(manifest.short_name).toBe('OJT Flow');
    expect(manifest.display).toBe('standalone');
    expect(manifest.icons.length).toBeGreaterThanOrEqual(3);
  });

  test('toggles Dark Mode and persists across page reload', async ({ page }) => {
    await page.goto('/');
    const toggleBtn = page.getByRole('button', { name: /switch to dark theme/i });
    await expect(toggleBtn).toBeVisible();
    await toggleBtn.click();
    await expect(page.locator('html')).toHaveClass(/dark/);

    await page.reload();
    await expect(page.locator('html')).toHaveClass(/dark/);
  });

  test('renders calm error state on /verify/invalid-token without uncaught page errors', async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.goto('/verify/short');
    await expect(
      page.getByRole('heading', { name: /verification link unavailable/i }),
    ).toBeVisible();
    expect(pageErrors).toEqual([]);
  });
});
