import { test, expect } from '@playwright/test';
import type { Book } from '../../lib/dashboardPages';

test('build, preview, save, publish and open a role-aware homepage', async ({
  page,
}) => {
  test.setTimeout(120000);
  const id = '123456789012345678',
    base = '/dashboard/' + id;
  let draft: Book = { home: '', pages: [] },
    live = draft,
    revision = 0;
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(() => {
    if (!localStorage.getItem('rolink-theme'))
      localStorage.setItem('rolink-theme', 'dark');
  });
  const branding = {
    id,
    name: 'Ro-Link Staff',
    subdomain: 'staff',
    hostname: 'staff.rolink.cloud',
    theme: 'sky',
    layout: 'standard',
  };
  const widgets = [
    {
      id: 'warnings',
      moduleId: 'sample',
      moduleName: 'Dispatch',
      title: 'Runtime warnings',
      source: 'runtime',
      display: 'table',
      filter: 'warn',
      columns: [{ field: 'message', label: 'Warning' }],
    },
  ];
  await page.route('**/api/**', async (route) => {
    const req = route.request(),
      url = new URL(req.url()),
      path = url.pathname;
    let json: unknown =
      (
        {
          '/api/auth/session': {
            user: { id, name: 'Jamie' },
            expires: '2099-01-01T00:00:00Z',
          },
          '/api/guilds': [
            {
              id,
              name: 'Ro-Link Staff',
              permissions: '8',
              owner: true,
              hasBot: true,
            },
          ],
          '/api/user/permissions': {
            is_admin: true,
            can_access_dashboard: true,
            can_access_live_panel: true,
          },
          '/api/site-banners': { banners: [] },
          '/api/dashboard/custom-dashboard': branding,
          ['/api/custom-dashboard/' + id]: branding,
          '/api/discord/roles': [{ id: '12', name: 'Staff' }],
          '/api/dashboard/pages/servers': [
            {
              id: 'game-1',
              place_id: '1001',
              player_count: 42,
              updated_at: '2026-11-11T01:00:00Z',
            },
          ],
          '/api/dashboard/live-panel': {
            playerActivity: [13, 9, 6, 11, 5].flatMap((count, i) =>
              Array.from({ length: count }, () => ({
                occurred_at: '2026-11-11T' + (18 - i) + ':00:00Z',
              })),
            ),
          },
          '/api/dashboard/runtime-logs': {
            logs: [{ level: 'warn', message: 'Check server capacity' }],
          },
          '/api/dashboard/staff-shifts': {
            settings: { enabled: true },
            wave: { quota_hours: 8 },
            staff: [
              {
                username: 'Jamie',
                active: true,
                seconds: 15120,
                wave_seconds: 15120,
                shift_count: 3,
              },
              {
                username: 'Rowan',
                active: true,
                seconds: 19600,
                shift_count: 4,
              },
              {
                username: 'Taylor',
                active: false,
                seconds: 8100,
                shift_count: 2,
              },
            ],
            current_shift_seconds: 3600,
            shifts: [],
          },
          '/api/dashboard/logs': [],
          '/api/reports': [],
        } as Record<string, unknown>
      )[path] || {};
    if (path === '/api/dashboard/pages') {
      if (url.searchParams.has('edit')) {
        if (req.method() === 'POST') {
          const body = req.postDataJSON();
          expect(body.revision).toBe(revision);
          draft = body.book;
          if (body.action === 'publish') live = draft;
          json = { revision: ++revision };
        } else
          json = { revision, book: draft, widgets, history: [], counts: {} };
      } else json = { book: live, widgets, checks: {} };
    }
    await route.fulfill({ json });
  });
  const button = (name: string) =>
    page.getByRole('button', { name, exact: true });
  await page.goto(base + '/settings/pages');
  await button('Game monitoring').click();
  await page.getByLabel('Page name', { exact: true }).fill('Operations');
  await page.getByRole('switch', { name: 'Default homepage' }).click();
  await button('Done').click();
  await button('Add widget').click();
  await page.getByRole('button', { name: /Runtime warnings/ }).click();
  await button('Done').click();
  await expect(page.getByText('Check server capacity').first()).toBeVisible();
  const resize = button('Resize Live servers');
  if (await resize.isVisible()) {
    await resize.press('ArrowRight');
    await expect(resize).toHaveText('7 / 12 columns');
    await resize.press('ArrowLeft');
  }
  await button('Preview').click();
  await button('Phone').click();
  await expect(page.locator('[data-slot=stat-value]')).toHaveText('42');
  await button('Edit').click();
  await page.screenshot({ path: test.info().outputPath('builder.png') });
  await button('New page').click();
  await page.getByRole('button', { name: /Shift desk/ }).click();
  await page.getByLabel('Page address', { exact: false }).fill('shift-desk');
  await page.getByLabel('Navigation group').fill('Workspace');
  await button('Done').click();
  for (const [name, query, content] of [
    ['FAQ', 'questions', 'Where do I start? | Read the handbook.'],
    ['Goal progress', 'target', '35 / 100'],
    ['Copyable text', 'copy', 'Welcome to the team!'],
    ['Team clock', 'UTC', ''],
  ]) {
    await button('Add widget').click();
    const search = page.getByLabel('Search widgets');
    await search.fill('xyzzy');
    await expect(page.getByText(/No widgets found/)).toBeVisible();
    await search.fill(query);
    await button(name).click();
    if (content)
      await page.getByRole('dialog').locator('textarea').fill(content);
    await button('Full').click();
    await button('Done').click();
  }
  await button('Save draft').click();
  await expect.poll(() => revision).toBe(1);
  expect(draft.pages[1].widgets.slice(-4).every((w) => w.width === 12)).toBe(
    true,
  );
  expect(live.pages.length).toBe(0);
  await button('Publish').click();
  await button('Confirm').click();
  await expect.poll(() => revision).toBe(2);
  await expect(page.getByText('Published', { exact: true })).toBeVisible();
  await page.goto(base);
  await expect(page.getByRole('heading', { name: 'Operations' })).toBeVisible();
  await expect(page.locator('[data-slot=stat-value]')).toHaveText('42');
  await expect(page.getByText('Check server capacity')).toHaveCount(2);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({ path: test.info().outputPath('homepage.png') });
  await button('Switch to light mode').click();
  await expect(page.locator('html')).not.toHaveClass(/dark/);
  await page.goto(base + '/pages/shift-desk');
  await expect(
    page.getByRole('heading', { name: 'Shift desk', exact: true }),
  ).toBeVisible();
  await expect(page.locator('html')).not.toHaveClass(/dark/);
  await page.getByText('Where do I start?').click();
  await expect(page.getByText('Read the handbook.')).toBeVisible();
  await expect(
    page.getByRole('progressbar', { name: 'Goal progress' }),
  ).toHaveAttribute('aria-valuenow', '35');
  await expect(button('Copy text')).toBeVisible();
  await expect(page.getByText('Your local time')).toBeVisible();
  await expect(button('Pause')).toBeVisible();
  await expect(button('End shift')).toBeVisible();
  await page.screenshot({ path: test.info().outputPath('shifts.png') });
  expect(errors).toEqual([]);
});
