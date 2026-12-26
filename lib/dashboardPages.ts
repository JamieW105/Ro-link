import { z } from 'zod';
import type { DashboardPermissions } from './gameAdmin';

export const labels = {
  faq: 'FAQ',
  snippet: 'Copyable text',
  goal: 'Goal progress',
  clock: 'Team clock',
  text: 'Rich text',
  section: 'Section',
  divider: 'Divider',
  announcement: 'Announcement',
  image: 'Image',
  links: 'Button group',
  countdown: 'Countdown',
  checklist: 'Checklist',
  table: 'Custom table',
  embed: 'Embedded content',
  servers: 'Live servers',
  players: 'Active players',
  activity: 'Player activity',
  runtime: 'Game logs',
  info: 'Server information',
  lookup: 'Player lookup',
  map: 'Server map',
  commands: 'Recent commands',
  control: 'Shift controls',
  active: 'Active staff',
  personal: 'My shifts',
  leaderboard: 'Staff leaderboard',
  history: 'Shift history',
  quota: 'Quota tracker',
  directory: 'Staff directory',
  hours: 'Staff activity',
  reports: 'Reports',
  punishments: 'Recent punishments',
  moderation: 'Moderation history',
  quick: 'Quick commands',
  watch: 'Player watchlist',
  appeals: 'Appeals',
  notes: 'Staff notes',
  statistics: 'Moderation statistics',
  metric: 'Custom statistic',
  module: 'Marketplace widget',
} as const;
export type Kind = keyof typeof labels;
export const permissions = [
  'can_access_dashboard',
  'can_access_live_panel',
  'can_view_logs',
  'can_view_runtime_logs',
  'can_manage_reports',
  'can_view_staff_shifts',
  'can_manage_staff_shifts',
  'can_manage_staff_notes',
  'can_manage_settings',
  'can_lookup',
  'is_admin',
] as const;
type Permission = (typeof permissions)[number];
export const required: Partial<Record<Kind, Permission>> = {
  activity: 'can_access_live_panel',
  runtime: 'can_view_runtime_logs',
  lookup: 'can_lookup',
  commands: 'can_view_logs',
  active: 'can_view_staff_shifts',
  leaderboard: 'can_view_staff_shifts',
  history: 'can_view_staff_shifts',
  quota: 'can_view_staff_shifts',
  directory: 'can_view_staff_shifts',
  hours: 'can_view_staff_shifts',
  reports: 'can_manage_reports',
  punishments: 'can_view_logs',
  moderation: 'can_view_logs',
  quick: 'can_access_live_panel',
  appeals: 'can_manage_reports',
  notes: 'can_manage_staff_notes',
  statistics: 'can_view_logs',
};
const key = z.string().regex(/^[a-zA-Z0-9_-]{1,80}$/);
const name = z.string().trim().min(1).max(100);
const role = z.string().regex(/^\d{1,22}$/);
const visibility = {
  roles: z.array(role).default([]),
  permission: z.enum(permissions).optional(),
};
export const feeds = [
  'servers',
  'players',
  'runtime',
  'commands',
  'reports',
  'history',
  'leaderboard',
  'activity',
  'active',
  'personal',
] as const;
const declaration = z
  .object({
    id: key,
    title: name,
    description: z.string().max(300).default(''),
    source: z.enum(feeds),
    event: key.optional(),
    display: z.enum(['table', 'count', 'bars', 'sum']),
    filter: z.string().max(120).default(''),
    columns: z
      .array(z.object({ field: key, label: name }).strict())
      .min(1)
      .max(10),
  })
  .strict();
export type Definition = z.infer<typeof declaration> & {
  moduleId: string;
  moduleName: string;
};
export function moduleWidgets(source: string) {
  const results: z.infer<typeof declaration>[] = [];
  for (const line of source.split(/\r?\n/)) {
    if (!/^\s*--\s*@rolink-widget\b/.test(line)) continue;
    try {
      const item = declaration.parse(
        JSON.parse(line.replace(/^\s*--\s*@rolink-widget\s*/, '')),
      );
      if (item.event && item.source !== 'runtime') throw Error();
      if (results.length >= 20 || results.some((x) => x.id === item.id))
        throw Error();
      results.push(item);
    } catch {
      throw Error(
        'Invalid @rolink-widget. Use one JSON declaration per line with unique IDs and up to 20 widgets.',
      );
    }
  }
  return results;
}
export const icons = [
  'FileText',
  'Home',
  'Clock',
  'Users',
  'Shield',
  'Terminal',
  'BookOpen',
  'ChartColumn',
  'Flag',
  'Server',
  'Settings',
  'Megaphone',
] as const;
export const widgetSchema = z.object({
  id: key,
  kind: z.enum(Object.keys(labels) as [Kind, ...Kind[]]),
  title: name,
  description: z.string().max(500).default(''),
  width: z.number().int().min(1).max(12).default(6),
  height: z.number().int().min(0).max(1200).default(0),
  newRow: z.boolean().default(false),
  content: z.string().max(16000).default(''),
  filter: z.string().max(180).default(''),
  job: z.string().max(100).default(''),
  limit: z.number().int().min(1).max(200).default(10),
  live: z.boolean().default(false),
  period: z
    .enum([
      'day',
      'week',
      '30-days',
      '6-months',
      'latest-wave',
      'previous-wave',
    ])
    .default('latest-wave'),
  start: z.iso.datetime().or(z.literal('')).default(''),
  end: z.iso.datetime().or(z.literal('')).default(''),
  source: z.enum(feeds).default('servers'),
  moduleKey: z.string().max(180).default(''),
  level: z.enum(['', 'debug', 'info', 'warn', 'error']).default(''),
  origin: z.enum(['', 'server', 'client']).default(''),
  aggregate: z.enum(['count', 'sum', 'average']).default('count'),
  column: z.string().max(64).default(''),
  ...visibility,
});
const pageSchema = z.object({
  id: key,
  title: name,
  slug: z
    .string()
    .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/)
    .max(80),
  icon: z.enum(icons).default('FileText'),
  group: name.default('Pages'),
  hidden: z.boolean().default(false),
  homeRoles: z.array(role).default([]),
  widgets: z.array(widgetSchema),
  ...visibility,
});
export const bookSchema = z
  .object({ pages: z.array(pageSchema), home: z.string().max(80).default('') })
  .superRefine((v, ctx) => {
    const unique = (values: string[], label: string) => {
      if (new Set(values).size !== values.length)
        ctx.addIssue({ code: 'custom', message: 'Duplicate ' + label });
    };
    unique(
      v.pages.map((p) => p.id),
      'page ID',
    );
    unique(
      v.pages.map((p) => p.slug),
      'page address',
    );
    unique(
      v.pages.flatMap((p) => p.homeRoles),
      'role homepage',
    );
    unique(
      v.pages.flatMap((p) => p.widgets.map((w) => w.id)),
      'widget ID',
    );
    if (v.home && !v.pages.some((p) => p.id === v.home))
      ctx.addIssue({ code: 'custom', message: 'Choose an existing homepage.' });
    for (const p of v.pages)
      for (const w of p.widgets) {
        if (w.start && w.end && Date.parse(w.end) <= Date.parse(w.start))
          ctx.addIssue({
            code: 'custom',
            message: w.title + ': end must follow start.',
          });
        if (w.kind === 'metric' && w.aggregate !== 'count' && !w.column.trim())
          ctx.addIssue({
            code: 'custom',
            message: w.title + ': select a numeric field.',
          });
        if (w.kind === 'module' && !w.moduleKey)
          ctx.addIssue({
            code: 'custom',
            message: 'Select an installed widget.',
          });
      }
  });
export type Widget = z.infer<typeof widgetSchema>;
export type Page = z.infer<typeof pageSchema>;
export type Book = z.infer<typeof bookSchema>;
export type Viewer = {
  roles: string[];
  permissions: Partial<DashboardPermissions>;
};
export function definitionKey(d: Definition) {
  return d.moduleId + ':' + d.id;
}
export function allowed(
  item: Pick<Page, 'roles' | 'permission'>,
  viewer: Viewer,
) {
  return (
    !!viewer.permissions.is_admin ||
    ((!item.permission || !!viewer.permissions[item.permission]) &&
      (!item.roles.length || item.roles.some((r) => viewer.roles.includes(r))))
  );
}
export function visibleBook(
  book: Book,
  viewer: Viewer,
  library: Definition[],
  now = Date.now(),
): Book {
  const pages = book.pages
    .filter((p) => allowed(p, viewer))
    .map((p) => ({
      ...p,
      widgets: p.widgets.filter((w) => {
        if (
          !allowed(w, viewer) ||
          (w.start && Date.parse(w.start) > now) ||
          (w.end && Date.parse(w.end) <= now)
        )
          return false;
        const source =
          w.kind === 'module'
            ? library.find((d) => definitionKey(d) === w.moduleKey)?.source
            : w.kind === 'metric'
              ? w.source
              : w.kind;
        return (
          !!source &&
          allowed({ roles: [], permission: required[source] }, viewer)
        );
      }),
    }));
  const home =
    pages.find((p) => p.homeRoles.some((r) => viewer.roles.includes(r))) ||
    pages.find((p) => p.id === book.home);
  return { home: home?.id || '', pages };
}
export function safeUrl(value: string, embed = false) {
  try {
    const u = new URL(value);
    if (u.protocol !== 'https:' || u.username || u.password) return '';
    if (
      embed &&
      !(
        (u.hostname === 'www.youtube-nocookie.com' &&
          u.pathname.startsWith('/embed/')) ||
        (u.hostname === 'player.vimeo.com' && u.pathname.startsWith('/video/'))
      )
    )
      return '';
    return u.href;
  } catch {
    return '';
  }
}

// Module authors emit tagged JSON from server Luau. Ignore untrusted client logs,
// unrelated messages and malformed events. Event data is display-only.
export function eventFields(row: Record<string, unknown>, event: string) {
  const prefix = '[widget:' + event + '] ';
  if (
    row.source !== 'server' ||
    typeof row.message !== 'string' ||
    !row.message.startsWith(prefix)
  )
    return [];
  try {
    const data = JSON.parse(row.message.slice(prefix.length));
    if (!data || Array.isArray(data) || typeof data !== 'object') return [];
    return [
      { ...data, job_id: row.job_id, created_at: row.created_at } as Record<
        string,
        unknown
      >,
    ];
  } catch {
    return [];
  }
}
