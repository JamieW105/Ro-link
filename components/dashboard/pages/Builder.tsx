'use client';
import { useState, useEffect, type ReactNode } from 'react';
import { useParams, useSearchParams } from 'next/navigation';
import {
  Plus,
  GripVertical,
  Copy,
  Pencil,
  Trash2,
  Monitor,
  Tablet,
  Smartphone,
  Settings,
  Eye,
  History,
  ArrowLeft,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
  DialogClose,
} from '@/components/ui/dialog';
import { Select } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Status } from '@/components/ui/status';
import {
  Sortable,
  SortableContent,
  SortableItem,
  SortableItemHandle,
} from '@/components/ui/sortable';
import { PageIcon } from '../PageIcon';
import { useDashboardFeedback } from '../DashboardFeedback';
import {
  bookSchema,
  widgetSchema,
  definitionKey,
  icons,
  labels,
  required,
  feeds,
  permissions,
  visibleBook,
  type Widget,
  type Page,
  type Book,
  type Definition,
  type Kind,
  type Viewer,
} from '@/lib/dashboardPages';
import { PageGrid, WidgetView } from './Widgets';
import { pageIcons } from './Published';
type Role = { id: string; name: string };
type Snapshot = {
  book: Book;
  revision: number;
  history: { revision: number; created_at: string; published: boolean }[];
  widgets: Definition[];
  counts: Record<string, number>;
  rolePermissions?: Record<string, Viewer['permissions']>;
};
type Mode = 'library' | 'widget' | 'page' | 'history' | 'create' | '';
const id = () => crypto.randomUUID();
const templates: Record<string, Kind[]> = {
  'Blank page': [],
  'Staff home': ['announcement', 'players', 'personal', 'reports', 'commands'],
  'Shift desk': ['control', 'personal', 'active', 'leaderboard', 'history'],
  'Game monitoring': ['servers', 'players', 'activity', 'runtime'],
  Moderation: ['lookup', 'reports', 'notes', 'moderation'],
  'Staff handbook': ['section', 'text', 'links', 'checklist'],
};
const catalog = {
  text: ['Content', 'Write instructions with headings and links'],
  section: ['Content', 'Group widgets under a heading'],
  divider: ['Content', 'Separate rows with a line'],
  announcement: ['Content', 'Share a message members can acknowledge'],
  image: ['Content', 'Display an image from a secure URL'],
  links: ['Content', 'Link to pages or external sites'],
  countdown: ['Content', 'Count down to an event'],
  checklist: ['Content', 'Give each member a task list'],
  table: ['Content', 'Organize information in rows and columns'],
  embed: ['Content', 'Show a YouTube or Vimeo video'],
  faq: ['Content', 'Answer common questions'],
  snippet: ['Content', 'Let members copy a message or code'],
  goal: ['Content', 'Track a target with a progress bar'],
  clock: ['Content', 'Compare local time with UTC'],
  servers: ['Game', 'Browse running game servers'],
  players: ['Game', 'See who is playing now'],
  activity: ['Game', 'Chart player activity'],
  runtime: ['Game', 'Read recent game events'],
  info: ['Game', 'Show game server details'],
  lookup: ['Game', 'Find a linked player'],
  map: ['Game', 'Plot server locations'],
  commands: ['Game', 'Review recent staff commands'],
  control: ['Staff shifts', 'Start, pause or finish a shift'],
  active: ['Staff shifts', 'See who is on duty'],
  personal: ['Staff shifts', 'Review your own shifts'],
  leaderboard: ['Staff shifts', 'Rank staff by time worked'],
  history: ['Staff shifts', 'Browse past shifts'],
  quota: ['Staff shifts', 'Compare hours worked with quotas'],
  directory: ['Staff shifts', 'Find staff members and roles'],
  hours: ['Staff shifts', 'Chart staff hours'],
  reports: ['Moderation', 'Review player reports'],
  punishments: ['Moderation', 'See recent moderation actions'],
  moderation: ['Moderation', 'Browse moderation records'],
  quick: ['Moderation', 'Run commands for a player'],
  watch: ['Moderation', 'Monitor selected players'],
  appeals: ['Moderation', 'Open appeal review threads'],
  notes: ['Moderation', 'Read staff notes'],
  statistics: ['Moderation', 'Summarize moderation activity'],
  metric: ['Data', 'Count or summarize a filtered feed'],
} satisfies Record<Exclude<Kind, 'module'>, [string, string]>;
const hints: Partial<Record<Kind, string>> = {
  text: 'Use # for headings, **bold** and [label](https://…).',
  section: '',
  faq: 'One per line, for example What is a shift? | Time spent on duty.',
  snippet: 'Text members can copy',
  goal: 'Current amount and target, for example 35 / 100',
  announcement: 'Message with optional formatting',
  links: 'One per line: Label | https://… or Label | pages/slug',
  checklist: 'One task per line',
  table:
    'One row per line. Separate columns with | and start with the headings.',
  image: 'HTTPS image URL',
  embed: 'YouTube privacy-enhanced or Vimeo player URL',
  countdown: 'Event time',
  quick: 'One username command ID per line, e.g. kick',
  map: 'One location per line: Job ID | Latitude | Longitude | Region',
  watch: 'One Roblox username or ID per line',
  reports: 'Report status (PENDING or ALL)',
};
function fresh(kind: Kind, d?: Definition): Widget {
  return widgetSchema.parse({
    id: id(),
    kind,
    title: d?.title || labels[kind],
    description: d?.description || '',
    moduleKey: d ? definitionKey(d) : '',
    width: [
      'text',
      'section',
      'divider',
      'runtime',
      'history',
      'activity',
      'announcement',
      'commands',
    ].includes(kind)
      ? 12
      : 6,
    live: ['control', 'active', 'personal', 'watch', 'players'].includes(kind),
  });
}
function field(
  label: string,
  value: string,
  onChange: (v: string) => void,
  type = 'text',
) {
  return (
    <label className="grid gap-1.5 text-sm">
      {label}
      <Input
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    </label>
  );
}
function toggle(
  label: string,
  checked: boolean,
  onChange: (v: boolean) => void,
) {
  return (
    <label className="flex items-center gap-2 text-sm">
      <Switch checked={checked} onCheckedChange={onChange} />
      {label}
    </label>
  );
}
function select(
  label: string,
  value: string,
  items: readonly string[],
  change: (v: string) => void,
  empty = 'None',
) {
  return (
    <div className="grid min-w-0 gap-1.5 text-sm">
      {label}
      <Select
        aria-label={label}
        value={value}
        options={items.map((item) => ({
          value: item,
          label: item ? item.replaceAll('_', ' ') : empty,
        }))}
        onValueChange={change}
      />
    </div>
  );
}
function date(label: string, value: string, change: (v: string) => void) {
  const time = new Date(value);
  return field(
    label,
    value && !isNaN(+time)
      ? new Date(+time - time.getTimezoneOffset() * 60000)
          .toISOString()
          .slice(0, 16)
      : '',
    (v) => change(v ? new Date(v).toISOString() : ''),
    'datetime-local',
  );
}
function drag(label: string) {
  return (
    <SortableItemHandle
      render={
        <Button
          aria-label={'Reorder ' + label}
          type="button"
          variant="ghost"
          size="icon"
          className="size-8 shrink-0"
        />
      }
    >
      <GripVertical className="size-4" />
    </SortableItemHandle>
  );
}
function roleList(
  label: string,
  roles: Role[],
  chosen: string[],
  change: (v: string[]) => void,
) {
  const options = roles.concat(
    chosen
      .filter((r) => !roles.some((x) => x.id === r))
      .map((id) => ({ id, name: id })),
  );
  return (
    <fieldset className="space-y-2">
      <legend className="text-sm">{label}</legend>
      <div className="grid max-h-36 gap-2 overflow-y-auto rounded-md border border-border p-3 sm:grid-cols-2">
        {options.length ? (
          options.map((r) => (
            <label key={r.id} className="flex items-center gap-2 text-sm">
              <Checkbox
                checked={chosen.includes(r.id)}
                onCheckedChange={(v) =>
                  change(
                    v ? [...chosen, r.id] : chosen.filter((id) => r.id !== id),
                  )
                }
              />
              {r.name}
            </label>
          ))
        ) : (
          <span className="text-xs text-muted-foreground">No roles loaded</span>
        )}
      </div>
    </fieldset>
  );
}
function audience(
  roles: Role[],
  v: Pick<Page, 'permission' | 'roles'>,
  update: (v: Partial<Pick<Page, 'permission' | 'roles'>>) => void,
) {
  return (
    <>
      {select(
        'Additional permission',
        v.permission || '',
        ['', ...permissions],
        (permission) =>
          update({
            permission: (permission || undefined) as Page['permission'],
          }),
      )}
      {roleList(
        'Visible to any selected role · empty allows all dashboard members',
        roles,
        v.roles,
        (roles) => update({ roles }),
      )}
      <p className="text-xs text-muted-foreground">
        Administrators can see all pages. Data permissions still apply.
      </p>
    </>
  );
}
async function api(url: string, body?: unknown) {
  const r = await fetch(url, {
    cache: 'no-store',
    ...(body
      ? {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        }
      : {}),
  });
  const data = await r.json();
  if (!r.ok || (!data.book && !body))
    throw Error(data.error || 'Page builder unavailable.');
  return data as Snapshot;
}
export default function Builder() {
  const serverId = String(useParams().id),
    selected = useSearchParams().get('page');
  const url = '/api/dashboard/pages?edit=1&serverId=' + serverId;
  const { notify, confirm } = useDashboardFeedback();
  const [snapshot, setSnapshot] = useState<Snapshot>(),
    [book, setBook] = useState<Book>({ pages: [], home: '' }),
    [roles, setRoles] = useState<Role[]>([]);
  const [pid, choose] = useState(''),
    [wid, focus] = useState(''),
    [mode, show] = useState<Mode>(''),
    [busy, setBusy] = useState(false),
    [error, fail] = useState(''),
    [search, filter] = useState('');
  const [device, preview] = useState(''),
    [role, asRole] = useState('');
  const page = book.pages.find((p) => p.id === pid) || book.pages[0],
    w = page?.widgets.find((x) => x.id === wid);
  const dirty =
    !!snapshot && JSON.stringify(book) !== JSON.stringify(snapshot.book);
  useEffect(() => {
    let active = true;
    api(url)
      .then((s) => {
        if (active) {
          setSnapshot(s);
          setBook(s.book);
          choose(selected || '');
        }
      })
      .catch((e) => {
        if (active) fail(e.message);
      });
    fetch('/api/discord/roles?guildId=' + serverId)
      .then((r) => r.json())
      .then((data) => {
        if (active && Array.isArray(data))
          setRoles(data.filter((r) => r.id !== serverId));
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [url, serverId, selected]);
  useEffect(() => {
    if (!dirty) return;
    function warn(e: BeforeUnloadEvent) {
      e.preventDefault();
      e.returnValue = true;
    }
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);
  function patch(delta: Partial<Page>) {
    setBook({
      ...book,
      pages: book.pages.map((p) => (p === page ? { ...p, ...delta } : p)),
    });
  }
  function resize(item: Widget, width: number) {
    patch({
      widgets: page.widgets.map((t) =>
        t === item ? { ...t, width: Math.max(1, Math.min(12, width)) } : t,
      ),
    });
  }
  function edit(delta: Partial<Widget>) {
    patch({
      widgets: page.widgets.map((x) => (x === w ? { ...x, ...delta } : x)),
    });
  }
  function addPage(title: string, widgets: Widget[], original?: Page) {
    let n = book.pages.length + 1;
    while (book.pages.some((p) => p.slug === 'page-' + n)) n++;
    const p: Page = {
      icon: 'FileText',
      roles: [],
      group: 'Pages',
      hidden: false,
      ...original,
      id: id(),
      homeRoles: [],
      title,
      slug: 'page-' + n,
      widgets,
    };
    setBook({ ...book, pages: [...book.pages, p] });
    choose(p.id);
    show('page');
  }
  function add(kind: Kind, d?: Definition) {
    const item = fresh(kind, d);
    patch({ widgets: [...page.widgets, item] });
    focus(item.id);
    show('widget');
  }
  async function save(action: 'draft' | 'publish') {
    const check = bookSchema.safeParse(book);
    if (!check.success) {
      fail(
        check.error.issues
          .map((i) => i.path.join(' ') + ' · ' + i.message)
          .join(' / '),
      );
      return;
    }
    if (
      action === 'publish' &&
      !(await confirm(
        'Publish all pages and homepage assignments to this dashboard?',
      ))
    )
      return;
    setBusy(true);
    fail('');
    try {
      const result = await api(url, {
        action,
        revision: snapshot?.revision,
        book: check.data,
      });
      if (action === 'publish')
        window.dispatchEvent(new Event('dashboard-published'));
      setSnapshot(
        (s) =>
          s && {
            ...s,
            book: check.data,
            revision: result.revision,
            history: [
              {
                revision: result.revision,
                published: action === 'publish',
                created_at: new Date().toISOString(),
              },
              ...s.history,
            ],
          },
      );
      setBook((current) => (current === book ? check.data : current));
    } catch (e) {
      fail((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  if (!snapshot)
    return (
      <Status variant={error ? 'error' : 'default'}>
        {error || 'Loading pages…'}
      </Status>
    );
  const library = snapshot.widgets;
  const ctx = { serverId, library, preview: true, pageId: page?.id };
  const visible = role
    ? visibleBook(
        book,
        {
          roles: [role],
          permissions: snapshot.rolePermissions?.[role] || {
            can_access_dashboard: true,
          },
        },
        library,
      )
    : device
      ? visibleBook(
          book,
          { roles: [], permissions: { is_admin: true } },
          library,
        )
      : book;
  const sample =
    role && !snapshot.rolePermissions?.[role]?.can_access_dashboard
      ? undefined
      : visible.pages.find((p) => p.id === page?.id);
  const counts = snapshot.counts;
  let content: ReactNode = null;
  if (mode === 'create')
    content = (
      <div className="grid gap-3 sm:grid-cols-2">
        {Object.entries(templates).map(([title, kinds]) => (
          <Button
            type="button"
            key={title}
            variant="outline"
            className="h-auto flex-col items-start whitespace-normal py-4 text-left"
            onClick={() =>
              addPage(
                title,
                kinds.map((k) => fresh(k)),
              )
            }
          >
            {title}
            <span className="text-xs font-normal text-muted-foreground">
              {kinds.map((k) => labels[k]).join(', ') ||
                'Start with an empty grid'}
            </span>
          </Button>
        ))}
      </div>
    );
  if (mode === 'history')
    content = (
      <div className="space-y-2">
        {snapshot.history.length === 0 && 'No saved versions yet.'}
        {snapshot.history.map((h) => (
          <div
            key={h.revision}
            className="flex items-center justify-between gap-2 border-b border-border py-2 text-sm"
          >
            <div>
              #{h.revision} · {h.published ? 'Published' : 'Draft'}
              <p className="text-xs text-muted-foreground">
                {new Date(h.created_at).toLocaleString()}
              </p>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={async () => {
                if (
                  dirty &&
                  !(await confirm('Replace unsaved edits with this version?'))
                )
                  return;
                try {
                  const past = await api(url + '&revision=' + h.revision);
                  setBook(past.book);
                  choose('');
                  show('');
                } catch (e) {
                  notify((e as Error).message);
                }
              }}
            >
              Restore to editor
            </Button>
          </div>
        ))}
      </div>
    );
  if (mode === 'page' && page)
    content = (
      <>
        {field('Page name', page.title, (title) => patch({ title }))}
        {field(
          'Page address · /dashboard/' + serverId + '/pages/',
          page.slug,
          (slug) => patch({ slug }),
        )}
        <div className="grid gap-4 sm:grid-cols-2">
          {field('Navigation group', page.group, (group) => patch({ group }))}
          {select('Icon', page.icon, icons, (icon) =>
            patch({ icon: icon as Page['icon'] }),
          )}
        </div>
        {toggle('Hide from navigation', page.hidden, (hidden) =>
          patch({ hidden }),
        )}
        {toggle('Default homepage', book.home === page.id, (v) =>
          setBook({ ...book, home: v ? page.id : '' }),
        )}
        <details
          open={
            !!(page.homeRoles.length || page.roles.length || page.permission)
          }
        >
          <summary className="cursor-pointer text-sm font-medium">
            Role homepages and access
          </summary>
          <div className="mt-3 space-y-3">
            {roleList(
              'Homepage for these roles · first matching page wins',
              roles,
              page.homeRoles,
              (homeRoles) => patch({ homeRoles }),
            )}
            {audience(roles, page, patch)}
          </div>
        </details>
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={() =>
              addPage(
                page.title + ' copy',
                page.widgets.map((x) => ({ ...x, id: id() })),
                page,
              )
            }
          >
            <Copy size={16} />
            Duplicate page
          </Button>
          <Button
            type="button"
            variant="destructive"
            onClick={async () => {
              if (
                await confirm(
                  'Remove this page and its widgets from the draft?',
                )
              ) {
                setBook({
                  home: book.home === page.id ? '' : book.home,
                  pages: book.pages.filter((p) => p !== page),
                });
                choose('');
                show('');
              }
            }}
          >
            Delete page
          </Button>
        </div>
      </>
    );
  if (mode === 'library') {
    const query = search.trim().toLowerCase();
    const choices = [
      ...(Object.keys(catalog) as (keyof typeof catalog)[]).map((kind) => ({
        group: catalog[kind][0],
        title: labels[kind],
        detail: catalog[kind][1],
        key: kind,
        select: () => add(kind),
      })),
      ...library.map((d) => ({
        group: 'Marketplace',
        title: d.title,
        detail: d.moduleName,
        key: definitionKey(d),
        select: () => add('module', d),
      })),
    ].filter((item) =>
      [item.title, item.detail, item.group].some((text) =>
        text.toLowerCase().includes(query),
      ),
    );
    content = (
      <>
        {field('Search widgets', search, filter)}
        {!choices.length && (
          <p role="status">No widgets found. Try “players” or “task”.</p>
        )}
        {Array.from(new Set(choices.map((item) => item.group))).map((group) => (
          <div key={group}>
            <h3 className="mb-2 font-semibold">{group}</h3>
            <div className="grid gap-2 sm:grid-cols-2">
              {choices
                .filter((item) => item.group === group)
                .map((item) => (
                  <Button
                    type="button"
                    variant="outline"
                    key={item.key}
                    aria-label={item.title}
                    className="h-auto min-w-0 flex-col items-start gap-1 whitespace-normal py-3 text-left wrap-anywhere"
                    onClick={item.select}
                  >
                    {item.title}
                    <span className="text-xs font-normal text-muted-foreground">
                      {item.detail}
                    </span>
                  </Button>
                ))}
            </div>
          </div>
        ))}
        {!query && !library.length && (
          <p className="text-sm text-muted-foreground">
            Enable a marketplace module with widgets to see them here.
          </p>
        )}
      </>
    );
  }
  if (mode === 'widget' && w) {
    const hint = hints[w.kind];
    const source =
      library.find((d) => definitionKey(d) === w.moduleKey)?.source ||
      (w.kind === 'metric' ? w.source : w.kind);
    const data = ![
      'faq',
      'snippet',
      'goal',
      'clock',
      'text',
      'links',
      'table',
      'section',
      'divider',
      'image',
      'announcement',
      'checklist',
      'embed',
      'countdown',
      'quick',
    ].includes(source);
    content = (
      <>
        {field('Widget title', w.title, (title) => edit({ title }))}
        {field('Description', w.description, (description) =>
          edit({ description }),
        )}
        {w.kind === 'module' && (
          <Status>
            {library.find((d) => definitionKey(d) === w.moduleKey)
              ?.moduleName || 'Unavailable module'}
          </Status>
        )}
        {w.kind === 'metric' &&
          select('Data source', w.source, feeds, (source) =>
            edit({ source: source as Widget['source'] }),
          )}
        {w.kind === 'metric' && (
          <>
            {select(
              'Calculation',
              w.aggregate,
              ['count', 'sum', 'average'],
              (v) => edit({ aggregate: v as Widget['aggregate'] }),
            )}
            {w.aggregate !== 'count' &&
              field(
                'Numeric field, e.g. player_count or seconds',
                w.column,
                (v) => edit({ column: v }),
              )}
          </>
        )}
        {source === 'runtime' && (
          <div className="grid grid-cols-2 gap-3">
            {select(
              'Log level',
              w.level,
              ['', 'debug', 'info', 'warn', 'error'],
              (v) => edit({ level: v as Widget['level'] }),
              'All levels',
            )}
            {select(
              'Log source',
              w.origin,
              ['', 'server', 'client'],
              (v) => edit({ origin: v as Widget['origin'] }),
              'All sources',
            )}
          </div>
        )}
        {hint &&
          (w.kind === 'countdown' ? (
            date('Event time', w.content, (content) => edit({ content }))
          ) : (
            <label className="grid gap-2 text-sm">
              {hint}
              <Textarea
                rows={4}
                value={w.content}
                onChange={(e) => edit({ content: e.target.value })}
              />
            </label>
          ))}
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm">Width</span>
          {(['Third', 'Half', 'Full'] as const).map((label, i) => {
            const width = [4, 6, 12][i];
            return (
              <Button
                key={label}
                type="button"
                size="sm"
                aria-pressed={w.width === width}
                variant={w.width === width ? 'default' : 'outline'}
                onClick={() => edit({ width })}
              >
                {label}
              </Button>
            );
          })}
        </div>
        <details>
          <summary className="cursor-pointer text-sm font-medium">
            Custom size and row
          </summary>
          <div className="mt-3 grid grid-cols-2 gap-3">
            {field(
              'Width · 1–12 columns',
              String(w.width),
              (v) => edit({ width: Number(v) }),
              'number',
            )}
            {field(
              'Height · 0 for auto',
              String(w.height),
              (v) => edit({ height: Number(v) }),
              'number',
            )}
          </div>
          {toggle('Start a new row', w.newRow, (newRow) => edit({ newRow }))}
        </details>
        {data && (
          <>
            {required[source] && (
              <Status>Requires {required[source]?.replaceAll('_', ' ')}</Status>
            )}
            <div className="grid gap-3 sm:grid-cols-2">
              {field('Filter entries', w.filter, (filter) => edit({ filter }))}
              {field(
                'Entries · 1–200',
                String(w.limit),
                (v) => edit({ limit: Number(v) }),
                'number',
              )}
            </div>
            {[
              'runtime',
              'servers',
              'info',
              'players',
              'map',
              'watch',
              'activity',
            ].includes(source) &&
              field('Game server job ID · empty for all', w.job, (job) =>
                edit({ job }),
              )}
            {[
              'personal',
              'active',
              'leaderboard',
              'history',
              'hours',
              'quota',
            ].includes(source) &&
              select(
                'Reporting period',
                w.period,
                [
                  'day',
                  'week',
                  '30-days',
                  '6-months',
                  'latest-wave',
                  'previous-wave',
                ],
                (period) => edit({ period: period as Widget['period'] }),
              )}
            {toggle('Refresh every 30 seconds', w.live, (live) =>
              edit({ live }),
            )}
          </>
        )}
        <details open={!!(w.start || w.end || w.roles.length || w.permission)}>
          <summary className="cursor-pointer text-sm font-medium">
            Schedule and visibility
          </summary>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            {date('Show from', w.start, (start) => edit({ start }))}
            {date('Hide after', w.end, (end) => edit({ end }))}
          </div>
          {audience(roles, w, edit)}
        </details>
      </>
    );
  }
  return (
    <div className="space-y-6 pb-8">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-3 text-2xl font-semibold tracking-tight">
            <PageIcon name="dashboard" />
            Page builder
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Add widgets and preview your page. Save a draft or publish all pages
            together.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Status variant={dirty ? 'warning' : 'default'}>
            {dirty
              ? 'Unsaved changes'
              : snapshot.history[0]?.published
                ? 'Published'
                : snapshot.revision
                  ? 'Draft saved'
                  : 'New dashboard'}
          </Status>
          {dirty && (
            <Button
              type="button"
              variant="ghost"
              disabled={busy}
              onClick={async () => {
                if (
                  await confirm(
                    'Discard your edits and return to the last saved version?',
                  )
                ) {
                  setBook(snapshot.book);
                  fail('');
                }
              }}
            >
              Discard
            </Button>
          )}
          <Button
            type="button"
            variant="outline"
            aria-label="Version history"
            onClick={() => show('history')}
          >
            <History size={16} />
          </Button>
          <Button
            type="button"
            variant="outline"
            disabled={busy || !dirty}
            onClick={() => save('draft')}
          >
            Save draft
          </Button>
          <Button
            type="button"
            disabled={busy || (!snapshot.revision && !dirty)}
            onClick={() => save('publish')}
          >
            Publish
          </Button>
        </div>
      </header>
      {error && (
        <p className="text-destructive" role="alert">
          {error}
        </p>
      )}
      <div
        className={
          device
            ? ''
            : 'grid items-start gap-5 xl:grid-cols-[245px_minmax(0,1fr)]'
        }
      >
        {!device && (
          <Card>
            <CardHeader>
              <CardTitle>Pages</CardTitle>
              <CardDescription>Drag to reorder navigation.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 px-3">
              <Sortable
                value={book.pages.map((p) => p.id)}
                onValueChange={(ids) =>
                  setBook({
                    ...book,
                    pages: ids.map((key) =>
                      book.pages.find((p) => p.id === key)!,
                    ),
                  })
                }
              >
                <SortableContent className="space-y-1">
                  {book.pages.map((p) => {
                    const Icon = pageIcons[p.icon];
                    return (
                      <SortableItem
                        key={p.id}
                        value={p.id}
                        className={
                          'flex items-center rounded-md ' +
                          (p === page ? 'bg-muted' : '')
                        }
                      >
                        {drag(p.title)}
                        <Button
                          type="button"
                          variant="ghost"
                          className="h-auto min-w-0 flex-1 justify-start px-1 text-left"
                          onClick={() => choose(p.id)}
                        >
                          <Icon size={15} />
                          <span className="truncate">{p.title}</span>
                        </Button>
                        {book.home === p.id && <Status>Home</Status>}
                      </SortableItem>
                    );
                  })}
                </SortableContent>
              </Sortable>
              <Button
                type="button"
                variant="outline"
                className="w-full"
                onClick={() => show('create')}
              >
                <Plus size={16} />
                New page
              </Button>
            </CardContent>
          </Card>
        )}
        {page ? (
          <div className="min-w-0 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-xl font-semibold">{page.title}</h2>
                <p className="text-xs text-muted-foreground">
                  {page.group} / {page.slug} · {counts[page.id + ':visit'] || 0}{' '}
                  views
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {device ? (
                  <>
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => preview('')}
                    >
                      <ArrowLeft size={16} />
                      Edit
                    </Button>
                    {[Monitor, Tablet, Smartphone].map((I, i) => (
                      <Button
                        type="button"
                        key={i}
                        variant={
                          device === ['100%', '768px', '390px'][i]
                            ? 'secondary'
                            : 'ghost'
                        }
                        aria-label={['Desktop', 'Tablet', 'Phone'][i]}
                        onClick={() => preview(['100%', '768px', '390px'][i])}
                      >
                        <I size={16} />
                      </Button>
                    ))}
                    <div className="w-44">
                      <Select
                        aria-label="Preview role"
                        options={[
                          { value: '', label: 'All widgets' },
                          ...roles.map((r) => ({ value: r.id, label: r.name })),
                        ]}
                        value={role}
                        onValueChange={asRole}
                      />
                    </div>
                  </>
                ) : (
                  <>
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => show('page')}
                    >
                      <Settings size={16} />
                      Page settings
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => preview('100%')}
                    >
                      <Eye size={16} />
                      Preview
                    </Button>
                    <Button
                      type="button"
                      onClick={() => {
                        filter('');
                        show('library');
                      }}
                    >
                      <Plus size={16} />
                      Add widget
                    </Button>
                  </>
                )}
              </div>
            </div>
            {device ? (
              <div className="mx-auto" style={{ maxWidth: device }}>
                {sample ? (
                  <PageGrid key={role} page={sample} ctx={ctx} />
                ) : (
                  <Status>Hidden for this role</Status>
                )}
              </div>
            ) : (
              <div className="@container">
                {!page.widgets.length && (
                  <Card className="border-dashed">
                    <CardHeader>
                      <CardTitle>Empty page</CardTitle>
                      <CardDescription>
                        Choose Add widget above. Start with rich text, a
                        checklist or live server data.
                      </CardDescription>
                    </CardHeader>
                  </Card>
                )}
                <Sortable
                  value={page.widgets.map((x) => x.id)}
                  orientation="mixed"
                  onValueChange={(ids) =>
                    patch({
                      widgets: ids.map((key) =>
                        page.widgets.find((x) => x.id === key)!,
                      ),
                    })
                  }
                >
                  <SortableContent className="grid grid-cols-12 items-start gap-3">
                    {page.widgets.map((x) => (
                      <SortableItem
                        key={x.id}
                        value={x.id}
                        className="col-span-full min-w-0 space-y-2 @2xl:col-[auto_/_span_var(--span)]"
                        style={
                          {
                            '--span': Math.min(12, Math.max(1, x.width)),
                            gridColumnStart: x.newRow ? 1 : undefined,
                          } as React.CSSProperties
                        }
                      >
                        <div className="flex flex-wrap items-center gap-1 rounded-md bg-muted px-1 py-1">
                          {drag(x.title)}
                          <span className="min-w-0 flex-1 truncate text-xs text-muted-foreground">
                            {labels[x.kind]}
                          </span>
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            aria-label={'Edit ' + x.title}
                            onClick={() => {
                              focus(x.id);
                              show('widget');
                            }}
                          >
                            <Pencil size={14} />
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            aria-label={'Duplicate ' + x.title}
                            onClick={() =>
                              patch({
                                widgets: [...page.widgets, { ...x, id: id() }],
                              })
                            }
                          >
                            <Copy size={14} />
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            aria-label={'Remove ' + x.title}
                            onClick={async () => {
                              if (await confirm('Remove ' + x.title + '?'))
                                patch({
                                  widgets: page.widgets.filter((y) => y !== x),
                                });
                            }}
                          >
                            <Trash2 size={14} />
                          </Button>
                        </div>
                        <WidgetView w={x} ctx={ctx} />
                        {x.kind === 'announcement' && (
                          <p className="text-xs text-muted-foreground">
                            {counts['ack:' + x.id] || 0} acknowledgements on the
                            saved message
                          </p>
                        )}
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="hidden h-6 w-full touch-none cursor-ew-resize text-xs text-muted-foreground @2xl:flex"
                          aria-label={'Resize ' + x.title}
                          title="Drag or use the left and right arrows"
                          onKeyDown={(e) => {
                            if (['ArrowLeft', 'ArrowRight'].includes(e.key)) {
                              e.preventDefault();
                              resize(
                                x,
                                x.width + (e.key === 'ArrowLeft' ? -1 : 1),
                              );
                            }
                          }}
                          onPointerDown={(e) => {
                            const handle = e.currentTarget,
                              grid = handle.parentElement?.parentElement;
                            if (!grid) return;
                            const start = e.clientX,
                              step = (grid.clientWidth + 12) / 12;
                            handle.setPointerCapture(e.pointerId);
                            handle.onpointermove = (event) =>
                              resize(
                                x,
                                x.width +
                                  Math.round((event.clientX - start) / step),
                              );
                            handle.onlostpointercapture = () => {
                              handle.onpointermove = null;
                            };
                          }}
                        >
                          {x.width} / 12 columns
                        </Button>
                      </SortableItem>
                    ))}
                  </SortableContent>
                </Sortable>
              </div>
            )}
          </div>
        ) : (
          <Card>
            <CardHeader>
              <CardTitle>Build your first page</CardTitle>
              <CardDescription>
                Start with a template or a blank page. The existing overview
                stays in place until you publish a default homepage.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {Object.keys(templates).map((name) => (
                <Button
                  key={name}
                  type="button"
                  variant="outline"
                  className="mb-2 mr-2"
                  onClick={() =>
                    addPage(
                      name,
                      templates[name].map((k) => fresh(k)),
                    )
                  }
                >
                  {name}
                </Button>
              ))}
            </CardContent>
          </Card>
        )}
      </div>
      <Dialog
        open={!!mode}
        onOpenChange={(open) => {
          if (!open) show('');
        }}
      >
        <DialogContent className="grid gap-3 overflow-hidden max-h-[90dvh] max-w-2xl grid-rows-[auto_auto_minmax(0,1fr)_auto]">
          <DialogTitle>
            {mode === 'create'
              ? 'New page'
              : mode === 'page'
                ? 'Page settings'
                : mode === 'history'
                  ? 'Version history'
                  : mode === 'widget'
                    ? 'Edit widget'
                    : 'Add widget'}
          </DialogTitle>
          <DialogDescription>
            {mode === 'history'
              ? 'Restore a version as a draft. Publish to make it live.'
              : mode === 'library'
                ? 'Search by name or purpose. Choose a widget to add it.'
                : mode === 'widget'
                  ? 'Changes appear on the page immediately. Save a draft to keep them.'
                  : mode === 'create'
                    ? 'Start from scratch or choose a template you can edit.'
                    : 'Use lowercase letters, numbers and hyphens for the page address.'}
          </DialogDescription>
          <div className="min-h-0 space-y-4 overflow-y-auto p-1">{content}</div>
          <DialogClose asChild>
            <Button type="button" className="justify-self-end">
              Done
            </Button>
          </DialogClose>
        </DialogContent>
      </Dialog>
    </div>
  );
}
