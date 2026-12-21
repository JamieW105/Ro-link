import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import {
  bookSchema,
  visibleBook,
  moduleWidgets,
  eventFields,
  safeUrl,
} from '../lib/dashboardPages';
const book = bookSchema.parse({
  home: 'main',
  pages: [
    {
      id: 'main',
      title: 'Main',
      slug: 'home',
      widgets: [
        { id: 'a', kind: 'text', title: 'Open' },
        { id: 'b', kind: 'runtime', title: 'Restricted' },
        {
          id: 'd',
          kind: 'module',
          moduleKey: 'module:events',
          title: 'Events',
        },
        { id: 'e', kind: 'text', title: 'Private', roles: ['12'] },
        {
          id: 'f',
          kind: 'announcement',
          title: 'Expired',
          end: '2024-01-01T00:00:00.000Z',
        },
      ],
    },
    {
      id: 'staff',
      slug: 'staff',
      title: 'Team',
      roles: ['12'],
      homeRoles: ['12'],
      widgets: [],
    },
  ],
});
const source =
  '-- @rolink-widget {"id":"events","title":"Events","source":"runtime","display":"table","columns":[{"field":"message","label":"Event"}]}';
const library = moduleWidgets(source).map((d) => ({
  ...d,
  moduleId: 'module',
  moduleName: 'Test',
}));
test('role homepage, schedules and source authorization apply before serializing', () => {
  const basic = visibleBook(book, { roles: [], permissions: {} }, library);
  assert.equal(basic.home, 'main');
  assert.equal(basic.pages.length, 1);
  assert.deepEqual(
    basic.pages[0].widgets.map((w) => w.id),
    ['a'],
  );
  const staff = visibleBook(
    book,
    { roles: ['12'], permissions: { can_view_runtime_logs: true } },
    library,
  );
  assert.equal(staff.home, 'staff');
  assert.deepEqual(
    staff.pages[0].widgets.map((w) => w.id),
    ['a', 'b', 'd', 'e'],
  );
  assert.deepEqual(
    visibleBook(
      book,
      { roles: [], permissions: { is_admin: true } },
      [],
    ).pages[0].widgets.map((w) => w.id),
    ['a', 'b', 'e'],
  );
});
test('developer declarations reject scripts, extra endpoints and duplicate IDs', () => {
  assert.deepEqual(moduleWidgets('return {}'), []);
  assert.throws(() => moduleWidgets(source + '\n' + source));
  assert.throws(() =>
    moduleWidgets(source.replace('runtime', 'https://example.org')),
  );
  assert.throws(() =>
    moduleWidgets(source.replace('{"id"', '{"script":"x","id"')),
  );
  assert.equal(safeUrl('javascript:alert(1)'), '');
  assert.equal(
    safeUrl('https://player.vimeo.com.evil.example/video/1', true),
    '',
  );
  assert.ok(safeUrl('https://www.youtube-nocookie.com/embed/abc', true));
});
test('invalid page paths, duplicate slugs and ambiguous role assignments fail', () => {
  const [a, b] = book.pages;
  for (const bad of [
    { slug: '../settings' },
    { slug: a.slug },
    { homeRoles: ['12', '12'] },
  ])
    assert.equal(
      bookSchema.safeParse({ ...book, pages: [a, { ...b, ...bad }] }).success,
      false,
    );
});
test('Postgres isolates drafts, rejects competing saves and removes orphan data', async () => {
  const db = new PGlite();
  try {
    await db.exec(
      'create role service_role; create role anon; create role authenticated; create table custom_dashboard_domains(id uuid primary key);',
    );
    const migration = await readFile(
      'supabase/migrations/20261221224437_dashboard_pages.sql',
      'utf8',
    );
    await db.exec(migration);
    await db.exec(migration);
    const id = '00000000-0000-4000-8000-000000000001';
    await db.query('insert into custom_dashboard_domains values ($1)', [id]);
    const save = (rev: number, published: boolean) =>
      db.query(
        'insert into dashboard_page_versions(dashboard_id,revision,published,author,book) values($1,$2,$3,$4,$5)',
        [id, rev, published, '1', JSON.stringify(book)],
      );
    await save(1, true);
    await save(2, false);
    await assert.rejects(save(2, true));
    assert.deepEqual(
      (
        await db.query(
          'select revision from dashboard_page_versions where published',
        )
      ).rows,
      [{ revision: 1 }],
    );
    for (let i = 0; i < 2; i++)
      await db.query("select dashboard_visit($1,'me','main')", [id]);
    assert.deepEqual(
      (await db.query('select hits::int from dashboard_page_events')).rows,
      [{ hits: 2 }],
    );
    assert.deepEqual(
      (await db.query('select hits::int from dashboard_page_totals($1)', [id]))
        .rows,
      [{ hits: 2 }],
    );
    await db.exec('set role authenticated');
    await assert.rejects(db.query('select * from dashboard_page_versions'));
    await db.exec('reset role;delete from custom_dashboard_domains');
    assert.equal(
      (await db.query('select * from dashboard_page_events')).rows.length,
      0,
    );
    assert.equal(
      (await db.query('select * from dashboard_page_versions')).rows.length,
      0,
    );
  } finally {
    await db.close();
  }
});

test('module events only read matching structured server output', () => {
  const message = '[widget:event] {"coins":41,"job_id":"wrong"}';
  assert.deepEqual(eventFields({ message, source: 'client' }, 'event'), []);
  assert.deepEqual(eventFields({ message, source: 'server' }, 'other'), []);
  assert.deepEqual(
    eventFields(
      { message: '[widget:event] invalid', source: 'server' },
      'event',
    ),
    [],
  );
  const [entry] = eventFields(
    { message, source: 'server', job_id: 'real' },
    'event',
  );
  assert.equal(entry.job_id, 'real');
  assert.equal(entry.coins, 41);
});
