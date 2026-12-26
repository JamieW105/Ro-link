import { expect, test, type Page } from '@playwright/test';
import { encode } from 'next-auth/jwt';
import sharp from 'sharp';

const id = '123456789012345678';
const branding = {
  id,
  subdomain: 'club',
  hostname: 'club.rolink.cloud',
  hostnames: ['club.rolink.cloud'],
  layout: 'standard',
  theme: 'emerald',
  metadata: { title: 'Club', description: 'Staff area', logoUrl: '', supportUrl: 'https://example.org/help' },
};
const addon = {
  id: 'sample',
  name: 'Tools',
  version: '1.0.0',
  status: 'DRAFT',
  category: 'General',
  description: 'Test project',
  coverImages: [],
};
const cover = id + '/cccccccc-0000-0000-0000-000000000000.webp';

async function mock(page: Page, signedIn = true) {
  const writes: { path: string; body: Record<string, unknown> }[] = [];
  let scriptRequest = '';
  await page.addInitScript(() => localStorage.setItem('rolink-theme', 'light'));
  await page.route('**/api/**', async (route) => {
    const req = route.request();
    const path = new URL(req.url()).pathname;
    let json: unknown = {};
    if (path === '/api/dashboard/creator/module-covers') {
      const data = await new Response(new Uint8Array(req.postDataBuffer()!), {
        headers: { 'Content-Type': req.headers()['content-type'] },
      }).formData();
      const file = data.get('file') as File;
      expect(file.type).toBe('image/webp');
      expect(file.size).toBeLessThanOrEqual(2 * 1024 * 1024);
      return route.fulfill({ json: { path: cover } });
    }
    if (path.startsWith('/api/module-covers/'))
      return route.fulfill({
        contentType: 'image/webp',
        body: await sharp({ create: { width: 10, height: 10, channels: 3, background: 'red' } })
          .webp()
          .toBuffer(),
      });
    if (req.method() === 'PATCH') writes.push({ path, body: req.postDataJSON() });
    if (path === '/api/auth/session' && signedIn)
      json = { user: { id, name: 'Developer' }, expires: '2099-01-01T00:00:00Z' };
    if (path === '/api/guilds') json = [{ id, name: 'Club', permissions: '8', owner: true, hasBot: true }];
    if (path === '/api/user/permissions')
      json = { is_admin: true, can_access_dashboard: true, can_access_live_panel: true };
    if (path === '/api/site-banners') json = { banners: [] };
    if (path === '/api/custom-dashboard/' + id || path === '/api/dashboard/custom-dashboard')
      json = { ...branding, ...(req.method() === 'PATCH' ? req.postDataJSON() : {}) };
    if (path === '/api/dashboard/modules/ide') json = { modules: [addon] };
    if (path.endsWith('/ide/sample'))
      json = {
        module: addon,
        project: { manifest: { name: 'Tools', version: '1.0.0', entrypoints: { server: 'Main.server' } }, revision: 1 },
        files: [
          {
            id: 'server',
            kind: 'server_script',
            name: 'Main.server',
            path: 'Main.server',
            sourceCode: 'return {}',
            revision: 1,
          },
        ],
      };
    if (path.endsWith('/manifest')) json = { manifest: req.postDataJSON().manifest, projectRevision: 2 };
    if (path.endsWith('/events')) {
      if (req.method() === 'POST') scriptRequest = req.postDataJSON().events[0].requestId;
      else {
        const first = new URL(req.url()).searchParams.get('cursor') === '0';
        const events = first
          ? [
              {
                type: 'tree.snapshot',
                payload: { roots: [{ id: 'lua', isScript: true, path: 'Workspace/Example', name: 'Example' }] },
              },
            ]
          : scriptRequest
            ? [
                {
                  type: 'script.contents',
                  requestId: scriptRequest,
                  revision: 'v1',
                  payload: { instanceId: 'lua', path: 'Workspace/Example', source: 'return true' },
                },
              ]
            : [];
        json = { connected: true, events, cursor: 1 };
        scriptRequest = '';
      }
    }
    await route.fulfill({ json });
  });
  return writes;
}

async function themes(page: Page) {
  const colors = () =>
    page
      .locator('[data-slot="card"]')
      .first()
      .evaluate((card) => {
        const style = getComputedStyle(card);
        const background = card.closest('.dice-shell,main.bg-background,div.bg-background');
        const primary = document.querySelector('button.bg-primary');
        return [
          style.backgroundColor,
          style.color,
          background && getComputedStyle(background).backgroundColor,
          primary && getComputedStyle(primary).backgroundColor,
        ];
      });
  const light = await colors();
  await page.getByRole('button', { name: 'Switch to dark mode' }).click();
  await expect(page.getByRole('button', { name: 'Switch to light mode' })).toBeVisible();
  const dark = await colors();
  expect(dark[0]).not.toBe(light[0]);
  expect(dark[1]).not.toBe(light[1]);
  if (light[2]) expect(dark[2]).not.toBe(light[2]);
  if (page.url().includes('/modules/ide')) expect(dark[3]).not.toBe(light[3]);
  if (page.url().includes('/custom-dashboard/' + id)) expect(dark[3]).toBe('rgb(52, 211, 153)');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
}

test('branded sign-in and missing dashboard keep both themes', async ({ page }) => {
  await mock(page, false);
  await page.goto('/custom-dashboard/' + id);
  await expect(page.getByRole('heading', { name: 'Club Dashboard' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Contact support' })).toHaveAttribute(
    'href',
    branding.metadata.supportUrl,
  );
  await themes(page);
  await page.goto('/custom-dashboard/not-found?subdomain=unknown');
  await expect(page.getByRole('heading', { name: 'Dashboard not found' })).toBeVisible();
  await themes(page);
});

test('branding preview, keyboard layout choice, discard and save', async ({ page }) => {
  const writes = await mock(page);
  await page.goto('/dashboard/' + id + '/settings/dashboard');
  const title = page.getByLabel('Dashboard title', { exact: true });
  await expect(title).toHaveValue('Club', { timeout: 30000 });
  await themes(page);
  await title.fill('Staff');
  const preview = page.getByRole('region', { name: 'Sign-in preview' });
  await expect(preview.getByText('Staff Dashboard')).toBeVisible();
  await expect(preview.getByRole('button', { name: 'Sign in with Discord' })).toBeDisabled();
  await page.getByRole('button', { name: 'Discard changes' }).click();
  await expect(title).toHaveValue('Club');
  const layout = page.getByLabel('Navigation layout', { exact: true });
  await layout.click();
  await layout.fill('Slim');
  await expect(page.getByRole('option', { name: 'Slim Left Dock' })).toBeVisible();
  await layout.press('ArrowDown');
  await layout.press('Enter');
  await page.getByRole('button', { name: 'Save Settings' }).click();
  await expect.poll(() => writes[0]?.body.layout).toBe('compact');
});

test('IDE loads Luau, toggles theme, and saves compressed covers without changing visibility', async ({
  page,
  context,
}) => {
  const secret = process.env.PLAYWRIGHT_IDE_SECRET;
  test.skip(!secret, 'Run the isolated IDE test with PLAYWRIGHT_IDE_SECRET and matching dev server AUTH_SECRET.');
  const token = await encode({
    secret: secret!,
    token: { sub: id, name: 'Developer', accessTokenExpires: Date.now() + 3600000 },
  });
  await context.addCookies([{ name: 'next-auth.session-token', value: token, url: 'http://127.0.0.1:3100' }]);
  const writes = await mock(page);
  await page.goto('/dashboard/modules/ide?module=sample');
  await expect(page.locator('.monaco-editor').first()).toBeVisible({ timeout: 30000 });
  const files = page.getByRole('button', { name: 'Project files', exact: true });
  const diagnostics = page.getByRole('button', { name: 'Diagnostics', exact: true });
  await files.click();
  await expect(page.getByLabel('Search files')).toBeHidden();
  await diagnostics.press('Enter');
  await expect(diagnostics).toHaveAttribute('aria-expanded', 'false');
  await expect(page.getByText('No problems detected in open files.')).toBeHidden();
  await expect(page.locator('.monaco-editor').first()).toBeVisible();
  await page.getByRole('button', { name: 'Output', exact: true }).click();
  await expect(diagnostics).toHaveAttribute('aria-expanded', 'true');
  await files.click();
  await expect(page.getByLabel('Search files')).toBeVisible();
  await page.getByRole('button', { name: 'Commands', exact: true }).click();
  await expect(page.getByRole('dialog', { name: 'Run a command' })).toBeVisible();
  await page.keyboard.press('Escape');
  await themes(page);
  await page.getByRole('button', { name: 'Module info' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toHaveCSS('color-scheme', 'dark');
  await dialog.getByLabel('Upload cover images', { exact: true }).setInputFiles({
    name: 'cover.png',
    mimeType: 'image/png',
    buffer: await sharp({ create: { width: 16, height: 16, channels: 3, background: 'red' } })
      .png()
      .toBuffer(),
  });
  await expect(dialog.getByRole('img', { name: 'Cover 1' })).toBeVisible();
  await dialog.getByRole('button', { name: 'Save changes' }).click();
  await expect(dialog).toHaveCount(0);
  expect(writes.map((write) => write.path)).toEqual(['/api/dashboard/modules/ide/sample/manifest']);
  expect(writes[0].body.coverImages).toEqual([cover]);
  await page.getByLabel('Studio Explorer', { exact: true }).click();
  await page.getByRole('option', { name: 'Open Workspace/Example' }).click();
  await expect(page.getByRole('button', { name: 'Save to Studio', exact: true })).toBeDisabled({ timeout: 10000 });
  await page.getByRole('button', { name: 'Module info' }).click();
  await dialog.getByRole('button', { name: 'Delete module' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Cancel' }).click();
  await expect(dialog).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
});

test('creator library opens IDE projects and submits a dispute only after confirmation', async ({ page }) => {
  await mock(page);
  const messages: string[] = [];
  await page.route('**/api/dashboard/creator/modules', (route) =>
    route.fulfill({
      json: { modules: [{ ...addon, slug: 'tools', status: 'REJECTED', moderationNote: 'Please clarify usage.' }] },
    }),
  );
  await page.route('**/api/dashboard/creator/modules/sample/disputes', (route) => {
    messages.push(route.request().postDataJSON().reason);
    return route.fulfill({ status: 201, json: {} });
  });
  await page.goto('/dashboard/creator/modules');
  await expect(page.getByRole('link', { name: 'New IDE project' })).toHaveAttribute(
    'href',
    '/dashboard/modules/ide?new=1',
  );
  await expect(page.getByRole('link', { name: 'Open Tools in Module IDE' })).toHaveAttribute(
    'href',
    '/dashboard/modules/ide?module=sample',
  );
  const dispute = page.getByRole('button', { name: 'Dispute decision' });
  await dispute.click();
  const submit = page.getByRole('button', { name: 'Submit dispute' });
  await expect(submit).toBeDisabled();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  expect(messages).toEqual([]);
  await dispute.click();
  const message = 'The usage instructions are in the project description.';
  await page.getByLabel('Reason', { exact: true }).fill(message);
  await submit.click();
  await expect(page.getByText('Dispute submitted for review.')).toBeVisible();
  expect(messages).toEqual([message]);
});

test('Module tools run local Luau, apply configuration and restore a checkpoint', async ({ page, context }) => {
  const secret = process.env.PLAYWRIGHT_IDE_SECRET;
  test.skip(!secret, 'Requires matching local auth secrets.');
  const token = await encode({
    secret: secret!,
    token: { sub: id, name: 'Developer', accessTokenExpires: Date.now() + 3600000 },
  });
  await context.addCookies([{ name: 'next-auth.session-token', value: token, url: 'http://127.0.0.1:3100' }]);
  await mock(page);
  const source = 'game.Players.PlayerAdded:Connect(function(player) assert(player.UserId > 0) print(player.Name) end)';
  const saved: string[] = [];
  await page.route('**/ide/sample', (route) =>
    route.fulfill({
      json: {
        module: addon,
        project: { revision: 1, manifest: { entrypoints: { server: 'Main.server' } } },
        files: [
          {
            id: 'main',
            path: 'Main.server',
            name: 'Main.server',
            kind: 'server_script',
            sourceCode: source,
            revision: 1,
          },
          {
            id: 'other',
            path: 'Other.module',
            name: 'Other.module',
            kind: 'shared_module',
            sourceCode: 'return {}',
            revision: 1,
          },
        ],
      },
    }),
  );
  await page.route('**/ide/sample/files', (route) => {
    saved.push(route.request().postDataJSON().sourceCode);
    return route.fulfill({ json: { file: { revision: saved.length + 1 }, projectRevision: saved.length + 1 } });
  });
  await page.goto('/dashboard/modules/ide?module=sample');
  await expect(page.locator('.monaco-editor').first()).toBeVisible({ timeout: 30000 });
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  const dialog = page.getByRole('dialog');
  const select = (name: string) => dialog.getByRole('button', { name, exact: true }).click();
  await button('Split editor').click();
  await expect(page.getByLabel('Second script', { exact: true })).toBeVisible();
  await button('Close split').click();
  await button('Test').click();
  await select('Run test');
  await expect(dialog.getByText('Passed', { exact: true })).toBeVisible({ timeout: 8000 });
  await expect(dialog.locator('pre')).toContainText('Builder123');
  expect(saved).toHaveLength(0);
  await select('Configuration');
  await select('Add field');
  await dialog.getByLabel('Key', { exact: true }).fill('coins');
  await dialog.getByLabel('Default value').fill('250');
  await select('Apply to script');
  await expect.poll(() => saved.length).toBe(1);
  expect(saved[0]).toContain('Default = 250');
  expect(saved[0].endsWith(source)).toBeTruthy();
  await button('Version history').click();
  await select('Restore script');
  expect(saved).toHaveLength(1);
  await select('Confirm restore and autosave');
  await expect.poll(() => saved[1]).toBe(source);
  await button('Find in project').click();
  await dialog.getByLabel('Find text').fill('UserId > 0');
  await dialog.getByLabel('Replacement').fill('UserId < 0');
  await select('Review');
  await select('Replace all in 1 scripts');
  await expect.poll(() => saved[2]).toContain('UserId < 0');
  await button('Test').click();
  await select('Run test');
  await expect(dialog.getByText('Failed', { exact: true })).toBeVisible({ timeout: 8000 });
  await expect(dialog.locator('pre')).toContainText('assertion failed');
});

test('IDE imports a legacy module and runs Init with its settings', async ({ page, context }) => {
  const secret = process.env.PLAYWRIGHT_IDE_SECRET;
  test.skip(!secret, 'Requires matching local auth secrets.');
  const token = await encode({
    secret: secret!,
    token: { sub: id, name: 'Developer', accessTokenExpires: Date.now() + 3600000 },
  });
  await context.addCookies([{ name: 'next-auth.session-token', value: token, url: 'http://127.0.0.1:3100' }]);
  await mock(page);
  const source = `CONFIG = { Enabled = { Type = "Bool", Default = false } }
local Module = {}
function Module.Init(context, settings)
  assert(context.Settings.Enabled == false and settings == context.Settings)
  game.Players.PlayerAdded:Connect(function(player) context.Log(context.Config.Enabled.Type, player.Name) end)
end
return Module`;
  let submitted: unknown;
  await page.route('**/modules/ide', (route) => {
    if (route.request().method() !== 'POST') return route.fallback();
    submitted = route.request().postDataJSON();
    return route.fulfill({ json: { module: addon } });
  });
  await page.route('**/ide/sample', (route) => route.fulfill({ json: {
    module: addon,
    project: { revision: 1, manifest: { entrypoints: { server: 'Server/Main.server' } } },
    files: [{ id: 'server', kind: 'server_script', name: 'Main.server', path: 'Server/Main.server', sourceCode: source, revision: 1 }],
  } }));
  await page.goto('/dashboard/modules/ide?new=1');
  await page.getByLabel('Legacy module').setInputFiles({ name: 'Tools.lua', mimeType: 'text/plain', buffer: Buffer.from(source) });
  await page.getByRole('button', { name: 'Create draft' }).click();
  await expect.poll(() => submitted).toEqual({ name: 'Tools', sourceCode: source });
  await page.getByRole('button', { name: 'Test', exact: true }).click();
  await page.getByRole('button', { name: 'Run test', exact: true }).click();
  await expect(page.getByRole('dialog').locator('pre')).toContainText('Bool Builder123');
});
