import { expect, test } from '@playwright/test';

// Run with isolated NextAuth credentials. Leave ordinary UI runs independent of OAuth configuration.
const root = 'http://127.0.0.1:3100';
const callback = 'https://club.rolink.cloud/dashboard/123/pages/shifts?tab=active#staff';
test.skip(process.env.NEXTAUTH_URL !== root || process.env.DISCORD_OAUTH_CLIENT_ID !== 'dashboard-test', 'Uses a local OAuth client');

test('custom dashboard starts Discord once on the main host and retains the return URL', async ({ page, context }) => {
  const starts: string[] = [];
  page.on('request', request => {
    if (request.url().endsWith('/api/auth/signin/discord')) starts.push(request.url());
  });
  await page.route('https://discord.com/**', route => route.fulfill({ contentType: 'text/html', body: 'Discord consent' }));
  await page.goto('/api/auth/custom-dashboard?callbackUrl=' + encodeURIComponent(callback));
  await page.waitForURL('https://discord.com/**');
  const consent = new URL(page.url());
  expect(consent.searchParams.get('redirect_uri')).toBe(root + '/api/auth/callback/discord');
  expect(consent.searchParams.get('state')).toBeTruthy();
  expect(starts).toEqual([root + '/api/auth/signin/discord']);
  const cookies = await context.cookies(root);
  expect(decodeURIComponent(cookies.find(c => c.name.endsWith('next-auth.callback-url'))?.value || '')).toBe(callback);
  await page.goto('/auth/signin?provider=discord&error=OAuthCallback&callbackUrl=' + encodeURIComponent(callback));
  await expect(page.getByRole('alert').filter({ hasText: 'could not be completed' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Sign in with Discord' })).toBeEnabled();
  expect(starts).toHaveLength(1);
});
