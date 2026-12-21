import { aggregateDashboardPermissions } from '@/lib/gameAdmin';
import { NextRequest, NextResponse } from 'next/server';
import {
  bookSchema,
  moduleWidgets,
  visibleBook,
  definitionKey,
  type Definition,
  type Book,
  type Widget,
} from '@/lib/dashboardPages';
import {
  canManageSettings,
  requireDashboardAccess,
} from '@/lib/serverDashboardAccess';
import { getSupabaseAdmin } from '@/lib/supabaseAdmin';
import { createHash } from 'node:crypto';

function json(body: unknown, status = 200) {
  return NextResponse.json(body, {
    status,
    headers: { 'Cache-Control': 'private, no-store' },
  });
}
const fail = (error: string, status = 400) => json({ error }, status);
const versions = 'dashboard_page_versions';
const events = 'dashboard_page_events';
async function library(serverId: string) {
  const db = getSupabaseAdmin();
  const { data: installed, error } = await db
    .from('server_addon_modules')
    .select('module_id')
    .eq('server_id', serverId)
    .eq('enabled', true);
  if (error) throw error;
  if (!installed?.length) return [];
  const result = await db
    .from('addon_modules')
    .select('id,name,source_code')
    .eq('status', 'PUBLISHED')
    .in(
      'id',
      installed.map((r: { module_id: string }) => r.module_id),
    );
  if (result.error) throw result.error;
  const list: Definition[] = [];
  for (const row of result.data || []) {
    try {
      for (const d of moduleWidgets(row.source_code || ''))
        list.push({ ...d, moduleId: row.id, moduleName: row.name });
    } catch {
      continue;
    }
  }
  return list;
}
function responsePrefix(widget: Widget) {
  const digest = createHash('sha256')
    .update(JSON.stringify([widget.title, widget.content, widget.start]))
    .digest('hex')
    .slice(0, 16);
  return widget.id + ':' + digest + ':';
}
async function handle(req: NextRequest) {
  const params = req.nextUrl.searchParams,
    serverId = params.get('serverId') || '';
  const editing = params.get('edit') === '1';
  let roles: string[] = [];
  const access = await requireDashboardAccess(
    serverId,
    editing ? canManageSettings : undefined,
    (r) => {
      roles = r;
    },
  );
  if ('error' in access) return access.error;
  const db = getSupabaseAdmin();
  const domain = await db
    .from('custom_dashboard_domains')
    .select('id,metadata')
    .eq('server_id', serverId)
    .order('created_at')
    .limit(1)
    .maybeSingle();
  if (domain.error) throw domain.error;
  if (!domain.data) return fail('Custom dashboard required.', 404);
  if (
    domain.data.metadata?.maintenance &&
    !canManageSettings(access.permissions)
  )
    return fail('Dashboard under maintenance.', 503);
  const id = domain.data.id;
  const rows = () =>
    db.from(versions).select('book,revision,published').eq('dashboard_id', id);
  const query = editing ? rows() : rows().eq('published', true);
  const head = await query
    .order('revision', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (head.error) throw head.error;
  const rev = head.data?.revision || 0;
  const requested = Number(params.get('revision'));
  let book: Book = head.data?.book || { pages: [], home: '' };
  if (editing && requested && req.method === 'GET') {
    const past = await rows().eq('revision', requested).maybeSingle();
    if (past.error) throw past.error;
    if (!past.data) return fail('Revision not found.', 404);
    book = past.data.book;
  }
  const body =
    req.method === 'POST' ? await req.json().catch(() => null) : null;
  if (req.method === 'POST' && !body) return fail('Missing request body.');
  const widgets =
    editing ||
    book.pages.some((p) => p.widgets.some((w) => w.kind === 'module'))
      ? await library(serverId)
      : [];
  if (editing) {
    if (body) {
      if (body.revision !== rev)
        return fail('The draft has changed. Reload before saving.', 409);
      if (!['draft', 'publish'].includes(body.action))
        return fail('Unknown action.');
      const parsed = bookSchema.safeParse(body.book);
      if (!parsed.success)
        return fail(
          parsed.error.issues
            .map((e) => e.path.join('.') + ' ' + e.message)
            .join('; ')
            .slice(0, 400),
        );
      if (JSON.stringify(parsed.data).length > 1500000)
        return fail('Dashboard exceeds the document size limit.');
      if (
        body.action === 'publish' &&
        parsed.data.pages.some((p) =>
          p.widgets.some(
            (w) =>
              w.kind === 'module' &&
              !widgets.some((d) => definitionKey(d) === w.moduleKey),
          ),
        )
      )
        return fail(
          'Remove unavailable marketplace widgets before publishing.',
        );
      const { error } = await db.from(versions).insert({
        dashboard_id: id,
        author: access.userId,
        revision: rev + 1,
        book: parsed.data,
        published: body.action === 'publish',
      });
      if (error?.code === '23505')
        return fail('Another editor saved first. Reload before saving.', 409);
      if (error) throw error;
      return json({ revision: rev + 1 });
    }
    const history = await db
      .from(versions)
      .select('revision,created_at,published,author')
      .eq('dashboard_id', id)
      .order('revision', { ascending: false })
      .limit(100);
    const analytics = await db.rpc('dashboard_page_totals', { d: id });
    if (history.error || analytics.error)
      throw history.error || analytics.error;
    const counts: Record<string, number> = Object.create(null);
    for (const row of analytics.data) {
      const key = row.page_id + ':' + row.item;
      counts[key] = (counts[key] || 0) + row.hits;
    }
    for (const page of book.pages)
      for (const widget of page.widgets) {
        if (widget.kind === 'announcement')
          counts['ack:' + widget.id] =
            counts[page.id + ':' + responsePrefix(widget) + '0'] || 0;
      }
    const roleRows = await db
      .from('dashboard_roles')
      .select('*')
      .eq('server_id', serverId);
    if (roleRows.error) throw roleRows.error;
    const rolePermissions = Object.fromEntries(
      roleRows.data.map(
        (row: { discord_role_id: string; can_access_dashboard?: boolean }) => [
          row.discord_role_id,
          aggregateDashboardPermissions(false, [row]),
        ],
      ),
    );
    return json({
      book,
      revision: rev,
      history: history.data,
      widgets,
      counts,
      rolePermissions,
    });
  }
  const view = visibleBook(
    book,
    { roles, permissions: access.permissions },
    widgets,
  );
  const page = view.pages.find((p) => p.id === body?.pageId);
  const actor = { dashboard_id: id, actor: access.userId };
  if (body) {
    if (!page) return fail('Page unavailable.', 404);
    if (body.item === 'visit') {
      const { error } = await db.rpc('dashboard_visit', {
        d: id,
        a: access.userId,
        p: page.id,
      });
      if (error) throw error;
      return json({ ok: true });
    }
    const widget = page.widgets.find((w) => w.id === body.widget);
    if (
      !widget ||
      !['announcement', 'checklist'].includes(widget.kind) ||
      !Number.isInteger(body.index) ||
      body.index < 0 ||
      body.index >=
        (widget.kind === 'announcement' ? 1 : widget.content.split('\n').length)
    )
      return fail('Invalid response.');
    const item = responsePrefix(widget) + body.index;
    const key = { ...actor, page_id: page.id, item };
    const { error } =
      body.checked === true
        ? await db.from(events).upsert(key)
        : await db.from(events).delete().match(key);
    if (error) throw error;
    return json({ ok: true });
  }
  const checks: Record<string, string[]> = Object.create(null);
  if (
    view.pages.some((p) =>
      p.widgets.some(
        (w) => w.kind === 'checklist' || w.kind === 'announcement',
      ),
    )
  ) {
    const result = await db
      .from(events)
      .select('item,page_id')
      .match(actor)
      .neq('item', 'visit');
    if (result.error) throw result.error;
    for (const p of view.pages)
      for (const w of p.widgets) {
        if (!['announcement', 'checklist'].includes(w.kind)) continue;
        const prefix = responsePrefix(w);
        checks[w.id] = result.data
          .filter(
            (r: { item: string; page_id: string }) =>
              r.page_id === p.id && r.item.startsWith(prefix),
          )
          .map((r: { item: string }) => r.item.slice(prefix.length));
      }
  }
  return json({
    book: view,
    checks,
    widgets: widgets.filter((d) =>
      view.pages.some((p) =>
        p.widgets.some(
          (w) => w.kind === 'module' && w.moduleKey === definitionKey(d),
        ),
      ),
    ),
  });
}
export async function GET(req: NextRequest) {
  try {
    return await handle(req);
  } catch (error) {
    console.error(
      '[Dashboard pages]',
      error instanceof Error ? error.message : 'Query failed',
    );
    return fail(
      'Dashboard pages unavailable. Check the dashboard pages migration.',
      500,
    );
  }
}
export const POST = GET;
