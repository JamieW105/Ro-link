import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { transpileModule, ModuleKind, ScriptTarget } from 'typescript';
import { NextRequest, NextResponse } from 'next/server';
import * as crypto from 'node:crypto';
import * as pages from '../lib/dashboardPages';
import { aggregateDashboardPermissions } from '../lib/gameAdmin';

type RecordRow = Record<string, unknown>;
// Exercise the same authorization, tenant filters and write handlers as the Next routes.
function fixture() {
  const role = {
    can_access_dashboard: true,
    can_manage_settings: false,
    can_view_runtime_logs: false,
  };
  const tables: Record<string, RecordRow[]> = {
    custom_dashboard_domains: [{ server_id: '1', id: 'domain' }],
    dashboard_page_versions: [],
    dashboard_page_events: [],
    dashboard_roles: [],
    server_addon_modules: [{ server_id: '2', module_id: 'dev', enabled: true }],
    addon_modules: [
      {
        id: 'dev',
        name: 'Game tools',
        status: 'PUBLISHED',
        source_code:
          '-- @rolink-widget {"id":"warn","title":"Warnings","source":"runtime","display":"table","columns":[{"field":"message","label":"Message"}]}\nreturn "private code"',
      },
    ],
  };
  function from(table: string) {
    let rows = tables[table].slice();
    const query = {
      select: () => query,
      eq: (key: string, v: unknown) => {
        rows = rows.filter((r) => r[key] === v);
        return query;
      },
      in: (key: string, values: unknown[]) => {
        rows = rows.filter((r) => values.includes(r[key]));
        return query;
      },
      order: (key: string) => {
        if (key === 'revision') rows.reverse();
        return query;
      },
      limit: (n: number) => {
        rows = rows.slice(0, n);
        return query;
      },
      maybeSingle: () => ({ data: rows[0] }),
      insert: (row: RecordRow) => {
        tables[table].push(row);
        return {};
      },
      then: (resolve: (r: unknown) => unknown) =>
        Promise.resolve({ data: rows }).then(resolve),
    };
    return query;
  }
  const dependencies: Record<string, unknown> = {
    'next/server': { NextResponse },
    'node:crypto': crypto,
    '@/lib/dashboardPages': pages,
    '@/lib/gameAdmin': { aggregateDashboardPermissions },
    '@/lib/supabaseAdmin': {
      getSupabaseAdmin: () => ({ from, rpc: () => ({ data: [] }) }),
    },
    '@/lib/serverDashboardAccess': {
      canManageSettings: (r: typeof role) => r.can_manage_settings,
      requireDashboardAccess: async (
        _id: string,
        predicate: ((r: typeof role) => boolean) | undefined,
        receive: (ids: string[]) => void,
      ) => {
        receive(['5']);
        return predicate && !predicate(role)
          ? { error: NextResponse.json({ error: 'Denied' }, { status: 403 }) }
          : { userId: 'member', permissions: role };
      },
    },
  };
  const source = readFileSync('app/api/dashboard/pages/route.ts', 'utf8');
  const compiled = transpileModule(source, {
    compilerOptions: {
      module: ModuleKind.CommonJS,
      target: ScriptTarget.ES2022,
    },
  }).outputText;
  const exports = {} as {
    GET: (req: NextRequest) => Promise<Response>;
    POST: (req: NextRequest) => Promise<Response>;
  };
  new Function('require', 'exports', compiled)((name: string) => {
    assert.ok(name in dependencies);
    return dependencies[name];
  }, exports);
  const call = (params: string, body?: unknown) => {
    const url = 'https://example.org/api/dashboard/pages?serverId=1' + params;
    return body
      ? exports.POST(
          new NextRequest(url, { method: 'POST', body: JSON.stringify(body) }),
        )
      : exports.GET(new NextRequest(url));
  };
  return { call, tables, role };
}
test('only enabled, installed and published developer widgets can be published and rendered', async () => {
  const { role, call, tables } = fixture();
  const book = {
    home: 'a',
    pages: [
      {
        id: 'a',
        title: 'Ops',
        slug: 'ops',
        roles: ['5'],
        widgets: [
          { id: 'w', title: 'Runtime', moduleKey: 'dev:warn', kind: 'module' },
        ],
      },
    ],
  };
  const edit = '&edit=1';
  const save = (action: string, revision: number) =>
    call(edit, { action, revision, book, author: 'spoofed' });
  assert.equal((await save('publish', 0)).status, 403);
  role.can_manage_settings = true;
  assert.equal((await save('publish', 0)).status, 400);
  tables.server_addon_modules[0].server_id = '1';
  assert.equal((await save('draft', 0)).status, 200);
  assert.equal(tables.dashboard_page_versions[0].author, 'member');
  assert.deepEqual((await (await call('')).json()).book.pages, []);
  assert.equal((await save('publish', 0)).status, 409);
  assert.equal((await save('publish', 1)).status, 200);
  role.can_manage_settings = false;
  assert.equal((await call(edit)).status, 403);
  const live = async () => (await call('')).json();
  assert.deepEqual((await live()).book.pages[0].widgets, []);
  role.can_view_runtime_logs = true;
  const allowed = await live();
  assert.equal(allowed.widgets.length, 1);
  assert.equal(allowed.book.home, 'a');
  assert.ok(!JSON.stringify(allowed).includes('private code'));
  tables.addon_modules[0].status = 'DRAFT';
  assert.deepEqual((await live()).widgets, []);
  tables.addon_modules[0].status = 'PUBLISHED';
  tables.server_addon_modules[0].enabled = false;
  assert.deepEqual((await live()).book.pages[0].widgets, []);
  tables.custom_dashboard_domains = [];
  assert.equal((await call('')).status, 404);
});
