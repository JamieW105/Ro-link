'use client';
import { useEffect, useState, type ReactNode } from 'react';
import { useDashboardFeedback } from '../DashboardFeedback';
import {
  Card,
  CardHeader,
  CardTitle,
  CardContent,
  CardDescription,
} from '@/components/ui/card';
import {
  Table,
  TableHeader,
  TableRow,
  TableHead,
  TableBody,
  TableCell,
} from '@/components/ui/table';
import {
  Stat,
  StatLabel,
  StatValue,
  StatDescription,
} from '@/components/ui/stat';
import { Progress } from '@/components/ui/progress';
import { Checkbox } from '@/components/ui/checkbox';
import { Status } from '@/components/ui/status';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Separator } from '@/components/ui/separator';
import {
  definitionKey,
  eventFields,
  labels,
  safeUrl,
  type Widget,
  type Definition,
  type Page,
  type Kind,
} from '@/lib/dashboardPages';
import { normalizeLivePlayerList } from '@/lib/livePlayers';
import type { ShiftReport } from '@/lib/staffShifts';
import Image from 'next/image';
import dynamic from 'next/dynamic';
const ServerMap = dynamic(() => import('./ServerMap').then((m) => m.ServerMap));

type Row = Record<string, unknown>;
type Context = {
  serverId: string;
  pageId: string;
  library: Definition[];
  checks?: Record<string, string[]>;
  preview?: boolean;
};
const list = (value: unknown): Row[] => (Array.isArray(value) ? value : []);
const string = (v: unknown) =>
  v == null ? '—' : typeof v === 'object' ? JSON.stringify(v) : String(v);
const number = (v: unknown) => Number(v) || 0;
const hours = (seconds: unknown) => (number(seconds) / 3600).toFixed(2);
function rowsTable(headings: string[], rows: ReactNode[][]) {
  return rows.length ? (
    <div className="overflow-auto">
      <Table>
        <TableHeader>
          <TableRow>
            {headings.map((h, i) => (
              <TableHead key={i}>{h}</TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((row, i) => (
            <TableRow key={i}>
              {row.map((cell, j) => (
                <TableCell className="max-w-96 break-words" key={j}>
                  {cell}
                </TableCell>
              ))}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  ) : (
    <p className="text-sm text-muted-foreground">No matching entries.</p>
  );
}
function metric(label: string, value: ReactNode, detail?: string) {
  return (
    <Stat>
      <StatLabel>{label}</StatLabel>
      <StatValue>{value}</StatValue>
      {detail && <StatDescription>{detail}</StatDescription>}
    </Stat>
  );
}
function bars(values: [string, number][]) {
  const max = Math.max(1, ...values.map((v) => v[1]));
  return values.length ? (
    <div className="space-y-3">
      {values.map(([k, v], i) => (
        <div key={i}>
          <div className="mb-1 flex justify-between gap-3 text-sm">
            <span>{k}</span>
            {v}
          </div>
          <div className="rounded bg-muted">
            <div
              style={{
                width: Math.min(100, Math.max(0, (v / max) * 100)) + '%',
              }}
              className="h-2 rounded bg-primary"
            />
          </div>
        </div>
      ))}
    </div>
  ) : (
    <Status>No activity</Status>
  );
}
function grouped(rows: Row[], key: string, limit: number) {
  const counts = new Map<string, number>();
  for (const row of rows) {
    const label = string(row[key]);
    counts.set(label, (counts.get(label) || 0) + 1);
  }
  return bars([...counts.entries()].slice(0, limit));
}
function urlFor(k: Kind, w: Widget, id: string, target: string) {
  const q = new URLSearchParams({ serverId: id }),
    path = (p: string) => '/api/dashboard/' + p + '?' + q;
  if (k === 'directory') return path('pages/directory');
  if (
    [
      'control',
      'personal',
      'active',
      'leaderboard',
      'history',
      'hours',
      'quota',
      'directory',
    ].includes(k)
  ) {
    if (['control', 'personal'].includes(k)) q.set('self', 'true');
    q.set('period', k === 'control' ? 'latest-wave' : w.period);
    return path('staff-shifts');
  }
  if (['info', 'servers', 'players', 'map', 'watch'].includes(k))
    return path('pages/servers');
  if (k === 'reports') {
    q.set('status', w.content.trim() || 'PENDING');
    return '/api/reports?' + q;
  }
  if (k === 'appeals') return path('pages/appeals');
  if (k === 'activity') return path('live-panel');
  if (k === 'runtime') {
    q.set('scope', 'all');
    q.set('level', w.level || '');
    q.set('source', w.origin || '');
    q.set('jobId', w.job);
    q.set('limit', '200');
    return path('runtime-logs');
  }
  if (['commands', 'punishments', 'moderation', 'statistics'].includes(k)) {
    q.set('limit', '200');
    return path('logs');
  }
  if ((k === 'lookup' || k === 'notes') && target) {
    q.set(/^\d+$/.test(target) ? 'robloxId' : 'robloxUsername', target);
    return path(k === 'notes' ? 'staff-notes' : 'user-profile');
  }
  return '';
}
async function request(url: string, body?: unknown) {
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
  if (!r.ok) throw Error(data.error || 'Request failed.');
  return data;
}
const pending = new Map<string, Promise<unknown>>();
function load(url: string) {
  const p = pending.get(url) || request(url).finally(() => pending.delete(url));
  pending.set(url, p);
  return p;
}
function useFeed(url: string, live: boolean, refresh: number) {
  const [state, set] = useState<{
    url: string;
    error?: string;
    data?: unknown;
  }>();
  useEffect(() => {
    if (!url) return;
    let alive = true,
      timer: ReturnType<typeof setTimeout>;
    async function update() {
      try {
        const data = await load(url);
        if (alive) set({ url, data });
      } catch (error) {
        if (alive) set({ url, error: (error as Error).message });
      }
      if (live && alive) timer = setTimeout(update, 30000);
    }
    void update();
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [url, live, refresh]);
  return state?.url === url ? state : undefined;
}
function TeamClock() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);
  return (
    <div className="grid gap-3 tabular-nums">
      {metric(
        'UTC',
        now.toISOString().slice(11, 19),
        now.toISOString().slice(0, 10),
      )}
      {metric(
        'Your local time',
        now.toLocaleTimeString(),
        now.toLocaleDateString(),
      )}
    </div>
  );
}

function Countdown({ target }: { target: string }) {
  const [now, set] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => set(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  const seconds = Math.max(0, Math.ceil((Date.parse(target) - now) / 1000));
  return Number.isFinite(seconds) ? (
    metric(
      'Time remaining',
      Math.floor(seconds / 86400) +
        'd ' +
        new Date((seconds % 86400) * 1000).toISOString().slice(11, 19),
      new Date(target).toLocaleString(),
    )
  ) : (
    <Status>Set an event time</Status>
  );
}
function contentLine(line: string) {
  if (line.startsWith('# '))
    return <h3 className="text-lg font-semibold">{line.slice(2)}</h3>;
  return (
    <p className="min-h-5 whitespace-pre-wrap">
      {line
        .split(/(\*\*[^*]+\*\*|\[[^\]]+\]\(https:\/\/[^)]+\))/g)
        .map((part, i) => {
          if (part.startsWith('**'))
            return <strong key={i}>{part.slice(2, -2)}</strong>;
          const m = part.match(/^\[([^\]]+)\]\((https:\/\/[^)]+)\)$/);
          return m && safeUrl(m[2]) ? (
            <a
              key={i}
              className="underline"
              href={safeUrl(m[2])}
              rel="noreferrer"
              target="_blank"
            >
              {m[1]}
            </a>
          ) : (
            part
          );
        })}
    </p>
  );
}
function Body({ w, ctx }: { w: Widget; ctx: Context }) {
  const { serverId, preview } = ctx;
  const d =
    w.kind === 'module'
      ? ctx.library.find((x) => definitionKey(x) === w.moduleKey)
      : undefined;
  const k = d?.source || (w.kind === 'metric' ? w.source : w.kind);
  const [target, setTarget] = useState(''),
    [query, setQuery] = useState(''),
    [filter, search] = useState(''),
    [refresh, reload] = useState(0),
    [busy, setBusy] = useState(false);
  const [checked, setChecked] = useState(() => ctx.checks?.[w.id] || []);
  const { confirm, notify, prompt } = useDashboardFeedback();
  const url = urlFor(k, w, serverId, target),
    state = useFeed(url, w.live, refresh);
  const lines = w.content.split('\n');
  async function act(path: string, body: object, done?: () => void) {
    if (busy || preview) return;
    setBusy(true);
    try {
      await request('/api/dashboard/' + path, { serverId, ...body });
      done?.();
      reload((n) => n + 1);
    } catch (e) {
      notify((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  function check(label: string, index: number) {
    const key = String(index);
    return (
      <label key={key} className="flex items-center gap-2 py-1">
        <Checkbox
          disabled={busy || preview}
          checked={checked.includes(key)}
          onCheckedChange={(v) =>
            act(
              'pages?serverId=' + serverId,
              { pageId: ctx.pageId, widget: w.id, index, checked: v },
              () =>
                setChecked(
                  v ? [...checked, key] : checked.filter((x) => x !== key),
                ),
            )
          }
        />
        {label}
      </label>
    );
  }
  if (k === 'text' || k === 'announcement')
    return (
      <>
        {lines.map((x, i) => (
          <div key={i}>{contentLine(x)}</div>
        ))}
        {k === 'announcement' && check('Acknowledge', 0)}
      </>
    );
  if (k === 'clock') return <TeamClock />;
  if (k === 'goal') {
    const match = w.content
      .trim()
      .match(/^(\d+(?:\.\d+)?)\s*\/\s*(\d+(?:\.\d+)?)$/);
    const current = Number(match?.[1]),
      target = Number(match?.[2]);
    if (!Number.isFinite(current) || !Number.isFinite(target) || target <= 0)
      return <Status>Enter a goal such as 35 / 100</Status>;
    return (
      <div className="space-y-3">
        {metric(
          'Progress',
          current.toLocaleString() + ' / ' + target.toLocaleString(),
        )}
        <Progress
          aria-label={w.title}
          value={Math.min(100, (current / target) * 100)}
        />
      </div>
    );
  }
  if (k === 'snippet')
    return w.content ? (
      <div className="space-y-3">
        <pre className="whitespace-pre-wrap wrap-anywhere rounded-md bg-muted p-3">
          {w.content}
        </pre>
        <Button
          type="button"
          variant="outline"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(w.content);
              notify('Text copied.');
            } catch {
              notify('Select the text above and copy it manually.');
            }
          }}
        >
          Copy text
        </Button>
      </div>
    ) : (
      <Status>Add text to copy</Status>
    );
  if (k === 'faq')
    return (
      <div className="divide-y">
        {lines.map((line, i) => {
          const split = line.indexOf('|');
          if (
            split < 1 ||
            !line.slice(0, split).trim() ||
            !line.slice(split + 1).trim()
          )
            return line.trim() || !w.content ? (
              <p className="py-2 text-muted-foreground" key={i}>
                Use Question | Answer on line {i + 1}
              </p>
            ) : null;
          return (
            <details className="py-2" key={i}>
              <summary className="cursor-pointer font-medium">
                {line.slice(0, split).trim()}
              </summary>
              <div className="mt-2">
                {contentLine(line.slice(split + 1).trim())}
              </div>
            </details>
          );
        })}
      </div>
    );
  if (k === 'checklist') return <>{lines.map((x, i) => x && check(x, i))}</>;
  if (k === 'countdown') return <Countdown target={w.content} />;
  if (k === 'links')
    return (
      <div className="flex flex-wrap gap-2">
        {lines.map((line, i) => {
          const [label, url] = line.split('|').map((x) => x.trim());
          const href = /^pages\/[a-z0-9-]+$/.test(url)
            ? '/dashboard/' + serverId + '/' + url
            : safeUrl(url);
          return href ? (
            <Button variant="outline" asChild key={i}>
              <a href={href} rel="noreferrer">
                {label}
              </a>
            </Button>
          ) : null;
        })}
      </div>
    );
  if (k === 'image' || k === 'embed') {
    const url = safeUrl(w.content, k === 'embed');
    if (!url) return <Status>Enter an approved HTTPS address</Status>;
    return k === 'embed' ? (
      <iframe
        title={w.title}
        src={url}
        sandbox="allow-scripts allow-presentation"
        referrerPolicy="no-referrer"
        className="aspect-video w-full rounded-lg"
      />
    ) : (
      <Image
        unoptimized
        width={960}
        height={540}
        src={url}
        alt={w.title}
        referrerPolicy="no-referrer"
        className="h-auto w-full rounded-lg"
      />
    );
  }
  if (k === 'table')
    return rowsTable(
      lines[0].split('|'),
      lines.slice(1).map((l) => l.split('|')),
    );
  if (k === 'quick')
    return (
      <div className="space-y-3">
        <Input
          aria-label="Target username"
          placeholder="Roblox username"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <div className="flex flex-wrap gap-2">
          {lines.filter(Boolean).map((cmd, i) => (
            <Button
              type="button"
              key={i}
              disabled={preview || busy || !query.trim()}
              variant="outline"
              onClick={async () => {
                if (await confirm('Run ' + cmd + ' for ' + query + '?'))
                  await act(
                    'command',
                    { command: cmd.trim(), args: { username: query.trim() } },
                    () => notify('Command submitted.'),
                  );
              }}
            >
              {cmd}
            </Button>
          ))}
        </div>
      </div>
    );
  const lookup = k === 'lookup' || k === 'notes';
  const form = lookup ? (
    <form
      className="mb-3 flex gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        setTarget(query.trim());
        reload((n) => n + 1);
      }}
    >
      <Input
        aria-label="Roblox username or ID"
        placeholder="Roblox username or ID"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
      <Button type="submit" disabled={!query.trim()}>
        Find
      </Button>
    </form>
  ) : null;
  if (!url) return form || <Status>Widget unavailable</Status>;
  if (!state || state.error)
    return (
      <>
        {form}
        {state?.error ? (
          <div role="alert">
            {state.error}{' '}
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => reload((n) => n + 1)}
            >
              Retry
            </Button>
          </div>
        ) : (
          <Status>Loading…</Status>
        )}
      </>
    );
  const data = state.data as Row,
    report = state.data as ShiftReport;
  if (k === 'lookup') {
    const u = data.verifiedUser as Row | null;
    return (
      <>
        {form}
        {u ? (
          rowsTable(
            ['Roblox', 'User ID', 'Discord ID'],
            [
              [
                string(u.robloxUsername),
                string(u.robloxId),
                string(u.discordId),
              ],
            ],
          )
        ) : (
          <Status>No linked account</Status>
        )}
      </>
    );
  }
  const staff = list(report.staff);
  let rows =
    k === 'activity'
      ? list(data.playerActivity)
      : k === 'notes'
        ? list(data.notes)
        : k === 'runtime'
          ? list(data.logs)
          : k === 'history'
            ? list(report.shifts)
            : Array.isArray(data)
              ? list(data)
              : staff;
  if (k === 'players' && (d || w.kind === 'metric'))
    rows = rows.flatMap((r) =>
      normalizeLivePlayerList(r.players).map((p) => ({ ...p, job_id: r.id })),
    );
  if (k === 'active') rows = rows.filter((r) => r.active);
  if (k === 'punishments')
    rows = rows.filter((r) =>
      /kick|ban|mute|warn|timeout/i.test(string(r.action)),
    );
  if (k === 'leaderboard' || k === 'hours')
    rows = [...rows].sort((a, b) => number(b.seconds) - number(a.seconds));
  if (w.job) rows = rows.filter((r) => (r.job_id || r.id) === w.job);
  if (k === 'map') {
    const locations = new Map(
      lines.map((line) => {
        const [job, latitude, longitude, region] = line
          .split('|')
          .map((part) => part.trim());
        return [
          job,
          { latitude: latitude || null, longitude: longitude || null, region },
        ] as const;
      }),
    );
    rows = rows.map((row) => ({ ...row, ...locations.get(string(row.id)) }));
  }
  if (k === 'watch')
    rows = rows
      .flatMap((r) =>
        normalizeLivePlayerList(r.players).map((p) => ({ ...p, job: r.id })),
      )
      .filter((p) =>
        lines.some(
          (x) =>
            x.trim() &&
            [p.username.toLowerCase(), p.userId].includes(
              x.trim().toLowerCase(),
            ),
        ),
      );
  if (d?.event) {
    const event = d.event;
    rows = rows.flatMap((row) => eventFields(row, event));
  }
  for (const q of [w.filter, filter, d?.filter])
    if (q)
      rows = rows.filter((row) =>
        JSON.stringify(row).toLowerCase().includes(q.toLowerCase()),
      );
  const subset = rows.slice(0, w.limit);
  if (d) {
    const columns = d.columns,
      read = (r: Row, i: number) =>
        Object.hasOwn(r, columns[i].field) ? r[columns[i].field] : null;
    if (d.display === 'bars')
      return bars(
        subset.map((r) => [
          string(read(r, 0)),
          number(read(r, columns.length - 1)),
        ]),
      );
    if (d.display === 'table')
      return rowsTable(
        columns.map((c) => c.label),
        subset.map((r) => columns.map((_, i) => string(read(r, i)))),
      );
    return metric(
      d.title,
      d.display === 'sum'
        ? rows.reduce((a, r) => a + number(read(r, 0)), 0)
        : rows.length,
      d.moduleName,
    );
  }
  if (k === 'players' && w.kind !== 'metric')
    return metric(
      'Active players',
      rows.reduce((a, r) => a + number(r.player_count), 0),
      rows.length + (rows.length === 1 ? ' live server' : ' live servers'),
    );
  if (w.kind === 'metric') {
    const values = rows.map((row) => number(row[w.column]));
    const sum = values.reduce((a, b) => a + b, 0);
    const result =
      w.aggregate === 'sum'
        ? sum
        : w.aggregate === 'average'
          ? values.length
            ? (sum / values.length).toFixed(2)
            : '—'
          : rows.length;
    return metric(
      labels[k],
      result,
      w.aggregate === 'count'
        ? 'Matching entries'
        : w.aggregate + ' · ' + w.column,
    );
  }
  if (k === 'personal' || k === 'control') {
    const me = staff[0],
      paused = report.control?.state === 'break',
      active = !!me?.active;
    return (
      <div className="space-y-3">
        {metric(
          active ? 'On duty' : paused ? 'On break' : 'Off duty',
          hours(k === 'personal' ? me?.seconds : report.current_shift_seconds) +
            ' h',
          hours(me?.wave_seconds) +
            ' of ' +
            (report.wave?.quota_hours ?? 0) +
            ' quota hours',
        )}
        {k === 'control' &&
          (report.settings?.enabled && !report.settings.automatic_start ? (
            <div className="flex gap-2">
              {(active
                ? ['break', 'stop']
                : paused
                  ? ['start', 'stop']
                  : ['start']
              ).map((action) => (
                <Button
                  type="button"
                  key={action}
                  disabled={busy || preview}
                  variant={action === 'stop' ? 'outline' : 'default'}
                  onClick={() => act('staff-shifts', { action })}
                >
                  {action === 'start'
                    ? paused
                      ? 'Resume'
                      : 'Start shift'
                    : action === 'stop'
                      ? 'End shift'
                      : 'Pause'}
                </Button>
              ))}
            </div>
          ) : (
            <Status>
              {report.settings?.enabled
                ? 'Automatic shifts'
                : 'Shifts disabled'}
            </Status>
          ))}
      </div>
    );
  }
  if (k === 'hours')
    return bars(
      subset.map((r) => [
        string(r.username) + ' (h)',
        Number(hours(r.seconds)),
      ]),
    );
  if (k === 'statistics') return grouped(rows, 'action', w.limit);
  if (k === 'activity' && !rows.length)
    return <Status>No recent joins or departures</Status>;
  if (k === 'activity')
    return grouped(
      rows.map((r) => ({
        ...r,
        hour: string(r.occurred_at).slice(0, 13).replace('T', ' ') + ':00 UTC',
      })),
      'hour',
      w.limit,
    );
  const columns: Partial<Record<Kind, string>> = {
    servers: 'id player_count join',
    info: 'id place_id player_count updated_at',
    map: 'id region player_count',
    watch: 'username userId job',
    runtime: 'created_at level message job_id',
    reports: 'reported_roblox_username reason status created_at',
    appeals: 'status created_at discord_thread_url',
    notes: 'created_by_tag note created_at',
    history: 'username started_at ended_at hours',
    quota: 'username quota',
    active: 'username hours',
    leaderboard: 'username hours shift_count',
    directory: 'username roles active',
  };
  const fields = (
    columns[k] || 'timestamp action target moderator reason'
  ).split(' ');
  return (
    <div className="space-y-3">
      {form}
      {!lookup && (
        <Input
          aria-label={'Search ' + w.title}
          placeholder="Search entries"
          value={filter}
          onChange={(e) => search(e.target.value)}
        />
      )}
      {k === 'map' && <ServerMap rows={subset} />}
      {k === 'notes' && target && (
        <Button
          type="button"
          variant="outline"
          disabled={preview || busy}
          onClick={async () => {
            const note = await prompt('Add a staff note for ' + target);
            if (note?.trim())
              await act('staff-notes', {
                note,
                [/^\d+$/.test(target) ? 'robloxId' : 'robloxUsername']: target,
              });
          }}
        >
          Add note
        </Button>
      )}
      {k === 'watch' && subset.length > 0 && (
        <Status variant="warning">Watchlist match</Status>
      )}
      {rowsTable(
        fields.map((f) =>
          f === 'player_count'
            ? 'Players'
            : f === 'id'
              ? 'Job'
              : f === 'shift_count'
                ? 'Shifts'
                : f[0].toUpperCase() + f.slice(1).replaceAll('_', ' '),
        ),
        subset.map((r) =>
          fields.map((f) => {
            if (f === 'shift_count') return number(r.shift_count);
            if (f === 'join')
              return r.place_id ? (
                <a
                  key={f}
                  className="underline"
                  href={
                    'roblox://placeId=' +
                    encodeURIComponent(string(r.place_id)) +
                    '&gameInstanceId=' +
                    encodeURIComponent(string(r.id))
                  }
                >
                  Join
                </a>
              ) : (
                '—'
              );
            if (f === 'id')
              return (
                <span
                  key={f}
                  title={string(r.id)}
                  className="inline-block max-w-32 truncate align-middle"
                >
                  {string(r.id)}
                </span>
              );
            if (f === 'active')
              return (
                <Status key={f} variant={r.active ? 'success' : 'default'}>
                  {r.active ? 'On duty' : 'Off duty'}
                </Status>
              );
            if (f === 'hours') return hours(r.seconds);
            if (f === 'quota') {
              const quota = report.wave?.quota_hours || 0,
                worked = hours(r.wave_seconds);
              return (
                <div className="min-w-28 space-y-2" key={f}>
                  {worked} / {quota} h
                  <Progress
                    aria-label={'Quota for ' + string(r.username)}
                    value={
                      quota ? Math.min(100, (Number(worked) / quota) * 100) : 0
                    }
                  />
                </div>
              );
            }
            if (f === 'discord_thread_url' && safeUrl(string(r[f])))
              return (
                <a key={f} href={string(r[f])} className="underline">
                  Review
                </a>
              );
            if (f === 'region')
              return string(r.region || r.location || 'Not reported');
            if (f.endsWith('_at') || f === 'timestamp')
              return r[f] ? new Date(string(r[f])).toLocaleString() : '—';
            return string(r[f]);
          }),
        ),
      )}
      {['reports', 'servers', 'commands'].includes(k) && (
        <Button asChild variant="outline" size="sm">
          <a href={'/dashboard/' + serverId + '/live-panel'}>Open live panel</a>
        </Button>
      )}
    </div>
  );
}
export function WidgetView({ w, ctx }: { w: Widget; ctx: Context }) {
  if (w.kind === 'divider') return <Separator className="my-2" />;
  if (w.kind === 'section')
    return (
      <div>
        <h2 className="text-lg font-semibold">{w.title}</h2>
        <p className="text-sm text-muted-foreground">{w.description}</p>
      </div>
    );
  return (
    <Card
      style={{ height: w.height || undefined }}
      className="min-w-0 overflow-auto break-words"
    >
      <CardHeader>
        <CardTitle>{w.title}</CardTitle>
        {w.description && <CardDescription>{w.description}</CardDescription>}
      </CardHeader>
      <CardContent className="text-sm">
        <Body
          key={ctx.serverId + ':' + w.id + ':' + w.start + ':' + w.content}
          w={w}
          ctx={ctx}
        />
      </CardContent>
    </Card>
  );
}
export function PageGrid({ page, ctx }: { page: Page; ctx: Context }) {
  return (
    <div className="@container">
      <div className="grid grid-cols-12 items-start gap-4">
        {page.widgets.map((w) => (
          <div
            key={w.id}
            className="col-span-full min-w-0 @2xl:col-[auto_/_span_var(--span)]"
            style={
              {
                '--span': w.width,
                gridColumnStart: w.newRow ? 1 : undefined,
              } as React.CSSProperties
            }
          >
            <WidgetView w={w} ctx={ctx} />
          </div>
        ))}
      </div>
    </div>
  );
}
