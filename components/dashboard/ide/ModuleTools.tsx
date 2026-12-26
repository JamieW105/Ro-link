'use client';

import { useEffect, useRef, useState } from 'react';
import { DiffEditor } from '@monaco-editor/react';
import { useTheme } from 'next-themes';
import {
  Settings2,
  BookOpen,
  CircleCheck,
  CircleAlert,
  FileCode2,
  History,
  ListChecks,
  Play,
  Plus,
  Search,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Status } from '@/components/ui/status';
import { Switch } from '@/components/ui/switch';
import { Card, CardHeader, CardTitle, CardContent, CardDescription } from '@/components/ui/card';
import { Dialog, DialogContent, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { moduleApiMetadata } from '@/lib/moduleApiMetadata';
import { MODULE_VERSION_PATTERN } from '@/lib/moduleVersions';
import {
  changes,
  configBlock,
  generateConfig,
  toolNames,
  type Script,
  type Tool,
  type Snapshot,
  type Field,
} from './tools';

type Props = {
  contrast: boolean;
  setContrast: (value: boolean) => void;
  shortcut: Tool;
  setShortcut: (value: Tool) => void;
  covers: number;
  issues: { file: string; line: number; message: string }[];
  tool: Tool;
  select: (tool: Tool | null) => void;
  moduleId: string;
  name: string;
  version: string;
  description: string;
  files: Script[];
  active?: Script;
  entry?: Script;
  manifest: Record<string, unknown>;
  open: (file: Script, line?: number) => void;
  apply: (updates: Script[]) => void;
  checkpoints: Snapshot[];
  checkpoint: (name: string) => void;
  validate: () => Promise<{ ready: boolean; problems: { message: string; file?: string; severity: string }[] }>;
};
const icons = [Play, Search, SlidersHorizontal, History, BookOpen, FileCode2, ListChecks, Settings2];
const options = (items: string[]) => items.map((value) => ({ value, label: value }));
const columns = 'grid gap-4 md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]';
export function ModuleTools(props: Props) {
  const { tool, select, name, entry } = props;
  return (
    <Dialog open onOpenChange={() => select(null)}>
      <DialogContent className="flex h-[min(760px,90dvh)] max-w-6xl flex-col overflow-hidden p-0 text-sm [&_svg]:size-4">
        <div className="flex items-center justify-between border-b border-border px-5 py-3">
          <div>
            <DialogTitle>{tool}</DialogTitle>
            <DialogDescription>
              {name} · v{props.version}
            </DialogDescription>
          </div>
          <Button type="button" size="icon" variant="ghost" aria-label="Close tools" onClick={() => select(null)}>
            <X />
          </Button>
        </div>
        <div className="flex min-h-0 flex-1 flex-col md:flex-row">
          <nav
            aria-label="Module tools"
            className="flex shrink-0 gap-1 overflow-x-auto border-b border-border bg-muted/50 p-2 md:w-52 md:flex-col md:border-b-0 md:border-r md:py-4"
          >
            {toolNames.map((item, i) => {
              const Icon = icons[i];
              return (
                <Button
                  key={item}
                  type="button"
                  variant={item === tool ? 'outline' : 'ghost'}
                  aria-pressed={item === tool}
                  className="shrink-0 justify-start"
                  onClick={() => select(item)}
                >
                  <Icon />
                  {item}
                </Button>
              );
            })}
          </nav>
          <div className="min-w-0 flex-1 overflow-auto p-4 md:p-6" key={tool}>
            {tool === 'Run module tests' && <TestLab {...props} />}
            {tool === 'Configuration' &&
              (entry ? <Configuration file={entry} apply={props.apply} /> : <p>Set a server entrypoint first.</p>)}
            {tool === 'Find in project' && <Find {...props} />}
            {tool === 'Version history' && <Versions {...props} />}
            {tool === 'API reference' && <Reference />}
            {tool === 'Inspector' && <Inspector {...props} />}
            {tool === 'Editor preferences' && (
              <Card>
                <CardHeader>
                  <CardTitle>Editor preferences</CardTitle>
                  <CardDescription>Saved in this browser</CardDescription>
                </CardHeader>
                <CardContent className="space-y-5">
                  <label className="flex items-center justify-between gap-3">
                    High contrast code theme
                    <Switch checked={props.contrast} onCheckedChange={props.setContrast} />
                  </label>
                  <div className="space-y-2">
                    Ctrl/⌘ + Shift + Enter
                    <Select
                      aria-label="Shortcut action"
                      value={props.shortcut}
                      options={options([...toolNames])}
                      onValueChange={(value) => props.setShortcut(value as Tool)}
                    />
                  </div>
                  <p className="text-muted-foreground">
                    Use F12 for a local function definition, Ctrl/⌘ + . for a quick fix or Shift + Alt + F to format
                    Luau.
                  </p>
                </CardContent>
              </Card>
            )}
            {tool === 'Publish readiness' && <Readiness {...props} />}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function TestLab({ files, entry, active }: Props) {
  const [target, setTarget] = useState(entry?.id || active?.id || files[0]?.id || '');
  const [event, setEvent] = useState('Player joined');
  const [username, setUsername] = useState('Builder123');
  const [command, setCommand] = useState('hello');
  const [result, setResult] = useState<{ status: string; output: string; title: string }>();
  const [running, setRunning] = useState(false);
  const stop = useRef<() => void>(() => {});
  useEffect(() => () => stop.current(), []);
  const script = files.find((f) => f.id === target);
  function run() {
    if (!script) return;
    const worker = new Worker('/module-test.worker.mjs', { type: 'module' });
    const title = script.path + ' · ' + event + ' · ' + username + (event === 'Command' ? ' · ' + command : '');
    setRunning(true);
    setResult(undefined);
    const finish = (status: string, output: string) => {
      stop.current();
      setRunning(false);
      setResult({ status, output, title });
    };
    const timer = setTimeout(() => finish('Timed out', 'Execution stopped after 5 seconds.'), 5000);
    stop.current = () => {
      clearTimeout(timer);
      worker.terminate();
    };
    worker.onerror = () => finish('Failed', 'Unable to load the local Luau runtime.');
    worker.onmessage = ({ data }) => finish(data.status, data.output);
    worker.postMessage({ files, entry: script.path, event, username, command });
  }
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-base font-semibold">Event simulator</h3>
          <p className="text-muted-foreground">Run draft Luau with simulated Roblox and Discord services.</p>
        </div>
        <Status variant="info">Local only</Status>
      </div>
      <Card>
        <CardContent className="grid gap-4 p-4 sm:grid-cols-2">
          <div className="space-y-2">
            Script
            <Select
              aria-label="Test script"
              options={files.map((f) => ({ value: f.id, label: f.path }))}
              value={target}
              onValueChange={setTarget}
            />
          </div>
          <div className="space-y-2">
            Event
            <Select
              aria-label="Test event"
              options={options(['Startup', 'Player joined', 'Player left', 'Command', 'Server shutdown'])}
              value={event}
              onValueChange={setEvent}
            />
          </div>
          <label className="space-y-2">
            Player
            <Input maxLength={50} value={username} onChange={(e) => setUsername(e.target.value)} />
          </label>
          {event === 'Command' && (
            <label>
              Command name
              <Input value={command} onChange={(e) => setCommand(e.target.value)} />
            </label>
          )}
          <div className="flex items-end sm:justify-end">
            <Button
              type="button"
              disabled={running || !script || !username.trim() || (event === 'Command' && !command.trim())}
              onClick={run}
            >
              <Play />
              {running ? 'Running…' : 'Run test'}
            </Button>
          </div>
        </CardContent>
      </Card>
      <Card aria-live="polite">
        <CardHeader className="flex-row items-center justify-between border-b border-border p-4">
          <CardTitle className="text-sm">Test output</CardTitle>
          {result && (
            <Status
              variant={result.status === 'Passed' ? 'success' : result.status === 'Skipped' ? 'warning' : 'error'}
            >
              {result.status}
            </Status>
          )}
        </CardHeader>
        <CardContent className="min-h-48 space-y-3 p-4">
          {result ? (
            <>
              <p className="text-xs text-muted-foreground">{result.title}</p>
              <pre className="whitespace-pre-wrap break-words font-mono text-[13px] leading-7">{result.output}</pre>
            </>
          ) : (
            <p className="text-muted-foreground">
              {running ? 'Starting Luau…' : 'Choose an event and run a test to see logs and assertions.'}
            </p>
          )}
        </CardContent>
      </Card>
      <p className="text-xs leading-5 text-muted-foreground">
        Mocks include Players, sibling modules, Init, Start, Commands and SendBotMessage. Global CONFIG fields supply default settings. Runs
        stop after five seconds. A pass means the handler completed without an error. It does not verify Roblox or
        Discord delivery.
      </p>
    </div>
  );
}

function Configuration({ file, apply }: { file: Script; apply: Props['apply'] }) {
  const block = configBlock(file.source);
  const [fields, setFields] = useState<Field[]>(block?.fields || []);
  const [index, setIndex] = useState(0);
  const [removed, setRemoved] = useState(false);
  const field = fields[index];
  const patch = (updates: Partial<Field>) => setFields(fields.map((f, i) => (i === index ? { ...f, ...updates } : f)));
  const invalid = fields.some(
    (f) =>
      !/^\w{1,80}$/.test(f.key) ||
      ['__proto__','constructor','prototype'].includes(f.key) ||
      !f.label.trim() ||
      fields.filter((x) => x.key === f.key).length > 1 ||
      (f.type === 'integer' && (!f.value.trim() || !Number.isSafeInteger(Number(f.value)))),
  );
  if (!block)
    return (
      <p>This script already contains a custom CONFIG block. Edit it in the source editor to preserve its contents.</p>
    );
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="font-semibold">Module settings</h3>
          <p className="text-muted-foreground">Generate a CONFIG table in {file.path}.</p>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => {
            setFields([
              ...fields,
              {
                key: 'setting_' + (fields.length + 1),
                label: 'New setting',
                description: '',
                type: 'integer',
                value: '0',
              },
            ]);
            setIndex(fields.length);
          }}
        >
          <Plus />
          Add field
        </Button>
      </div>
      <div className="flex flex-wrap gap-1">
        {fields.map((f, i) => (
          <Button type="button" variant={index === i ? 'secondary' : 'ghost'} key={i} onClick={() => setIndex(i)}>
            {f.label || f.key}
          </Button>
        ))}
      </div>
      <div className={columns}>
        {field ? (
          <Card>
            <CardContent className="space-y-3 p-4">
              <label className="block">
                Key
                <Input maxLength={80} value={field.key} onChange={(e) => patch({ key: e.target.value })} />
              </label>
              <label className="block">
                Label
                <Input maxLength={120} value={field.label} onChange={(e) => patch({ label: e.target.value })} />
              </label>
              <div>
                Type
                <Select
                  aria-label="Field type"
                  value={field.type}
                  options={[
                    { value: 'integer', label: 'Integer' },
                    { value: 'bool', label: 'Toggle' },
                    { value: 'string', label: 'Text' },
                  ]}
                  onValueChange={(type) =>
                    patch({ type, value: type === 'bool' ? 'false' : type === 'integer' ? '0' : '' })
                  }
                />
              </div>
              <label className="block">
                Description
                <Input
                  maxLength={300}
                  value={field.description}
                  onChange={(e) => patch({ description: e.target.value })}
                />
              </label>
              <div className="space-y-1">
                Default value
                {field.type === 'bool' ? (
                  <Switch
                    className="block"
                    aria-label="Default value"
                    checked={field.value === 'true'}
                    onCheckedChange={(v) => patch({ value: String(v) })}
                  />
                ) : (
                  <Input
                    aria-label="Default value"
                    type={field.type === 'integer' ? 'number' : 'text'}
                    maxLength={1000}
                    value={field.value}
                    onChange={(e) => patch({ value: e.target.value })}
                  />
                )}
              </div>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => {
                  setFields(fields.filter((_, i) => i !== index));
                  setIndex(0);
                  setRemoved(true);
                }}
              >
                <Trash2 />
                Remove field
              </Button>
            </CardContent>
          </Card>
        ) : (
          <p>Add a field to start building settings.</p>
        )}
        <Card>
          <CardHeader>
            <CardTitle>Administrator preview</CardTitle>
            <CardDescription>Default values shown at installation</CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            {fields.map((f, i) => (
              <div key={i} className="space-y-1">
                <div className="flex justify-between gap-2">
                  <strong className="break-all">{f.label}</strong>
                  {f.type === 'bool' && <Switch aria-label={f.label} checked={f.value === 'true'} disabled />}
                </div>
                <p className="break-words text-xs text-muted-foreground">{f.description}</p>
                {f.type !== 'bool' && <Input aria-label={f.label + ' preview'} readOnly value={f.value} />}
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
      {invalid && (
        <p role="alert">Use unique keys with letters, digits or underscores, nonempty labels and valid integers.</p>
      )}
      <Button
        type="button"
        disabled={invalid || (!fields.length && !removed)}
        onClick={() =>
          apply([{ ...file, source: (fields.length ? generateConfig(fields) + '\n\n' : '') + block.rest }])
        }
      >
        Apply to script
      </Button>
    </div>
  );
}

function Find({ files, open, apply }: Props) {
  const [query, setQuery] = useState('');
  const [replacement, setReplacement] = useState('');
  const [review, setReview] = useState(false);
  const matches = query ? files.filter((f) => f.source.includes(query)) : [];
  const updates = matches.map((f) => ({ ...f, source: f.source.split(query).join(replacement) }));
  return (
    <div className="space-y-4">
      <Input
        aria-label="Find text"
        placeholder="Find text in scripts (case sensitive)"
        value={query}
        onChange={(e) => {
          setQuery(e.target.value);
          setReview(false);
        }}
      />
      <div className="flex gap-2">
        <Input
          aria-label="Replacement"
          placeholder="Replace with"
          value={replacement}
          onChange={(e) => {
            setReplacement(e.target.value);
            setReview(false);
          }}
        />
        <Button
          type="button"
          variant="outline"
          disabled={!matches.length || query === replacement}
          onClick={() => setReview(!review)}
        >
          {review ? 'Cancel' : 'Review'}
        </Button>
      </div>
      <div className="flex items-center justify-between">
        <p>{matches.length} matching scripts</p>
        {review && (
          <Button type="button" onClick={() => apply(updates)}>
            Replace all in {updates.length} scripts
          </Button>
        )}
      </div>
      {matches.map((file) => (
        <Card key={file.id}>
          <CardHeader className="p-4">
            <CardTitle className="break-all text-sm">{file.path}</CardTitle>
          </CardHeader>
          <CardContent className="max-h-60 overflow-auto px-4 pb-3">
            {file.source.split('\n').map((line, j) =>
              line.includes(query) ? (
                <Button
                  key={j}
                  type="button"
                  variant="ghost"
                  className="h-auto w-full justify-start whitespace-pre-wrap break-all text-left font-mono text-xs"
                  onClick={() => open(file, j + 1)}
                >
                  {j + 1} · {review ? line.split(query).join(replacement) : line}
                </Button>
              ) : null,
            )}
          </CardContent>
        </Card>
      ))}
    </div>
  );
}

function Versions({ moduleId, files, active, checkpoints, checkpoint, apply }: Props) {
  const { resolvedTheme } = useTheme();
  const [versions, setVersions] = useState<{ id: string; version: string }[]>([]);
  const [remote, setRemote] = useState<Snapshot>();
  const [error, setError] = useState('');
  const [label, setLabel] = useState('');
  const [choice, setChoice] = useState('');
  const [path, setPath] = useState(active?.path || files[0]?.path || '');
  const [restore, setRestore] = useState(false);
  const url = '/api/dashboard/modules/ide/' + encodeURIComponent(moduleId) + '/versions';
  useEffect(() => {
    const controller = new AbortController();
    fetch(url, { signal: controller.signal })
      .then(async (r) => {
        if (!r.ok) throw Error();
        setVersions((await r.json()).versions || []);
      })
      .catch(() => {
        if (!controller.signal.aborted) setError('Could not load published versions.');
      });
    return () => controller.abort();
  }, [url]);
  useEffect(() => {
    if (!choice.startsWith('version:')) return;
    const controller = new AbortController();
    fetch(url + '?id=' + encodeURIComponent(choice.slice(8)), { signal: controller.signal })
      .then(async (r) => {
        if (!r.ok) throw Error();
        const data = await r.json();
        setRemote({
          name: choice,
          files: data.files
            .filter((f: { kind: string }) => ['server_script', 'client_script', 'shared_module'].includes(f.kind))
            .map((f: { path: string; sourceCode: string }) => ({ ...f, source: f.sourceCode || '' })),
        });
      })
      .catch(() => {
        if (!controller.signal.aborted) setError('Could not load this version.');
      });
    return () => controller.abort();
  }, [url, choice]);
  const snapshot = choice.startsWith('version:')
    ? remote?.name === choice
      ? remote
      : undefined
    : checkpoints[Number(choice || 0)];
  const current = files.find((f) => f.path === path);
  const earlier = snapshot?.files.find((f) => f.path === path);
  const summary = snapshot ? changes(snapshot.files, files) : [];
  return (
    <div className="space-y-4">
      <p className="text-muted-foreground">
        Compare a published version or a checkpoint with your draft. The last 12 checkpoints stay in this tab until
        reload.
      </p>
      <div className="flex gap-2">
        <Input
          aria-label="Checkpoint name"
          placeholder="Checkpoint name"
          maxLength={80}
          value={label}
          onChange={(e) => setLabel(e.target.value)}
        />
        <Button
          type="button"
          disabled={!label.trim()}
          onClick={() => {
            checkpoint(label.trim());
            setChoice('0');
            setLabel('');
            setRestore(false);
          }}
        >
          Save checkpoint
        </Button>
      </div>
      {error && <p role="alert">{error}</p>}
      <div className="grid gap-2 sm:grid-cols-2">
        <Select
          aria-label="Compare from"
          options={[
            ...checkpoints.map((c, i) => ({ label: c.name, value: String(i) })),
            ...versions.map((v) => ({ label: 'Published ' + v.version, value: 'version:' + v.id })),
          ]}
          value={choice || (checkpoints.length ? '0' : '')}
          onValueChange={(value) => {
            setChoice(value);
            setRestore(false);
            setError('');
          }}
        />
        <Select
          aria-label="Compare script"
          options={options(files.map((f) => f.path))}
          value={path}
          onValueChange={(value) => {
            setPath(value);
            setRestore(false);
          }}
        />
      </div>
      {snapshot && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p>Earlier source → Working draft</p>
            <Button
              type="button"
              variant={restore ? 'destructive' : 'outline'}
              disabled={!earlier || !current || earlier.source === current.source}
              onClick={() => {
                if (!restore) {
                  setRestore(true);
                  return;
                }
                if (current && earlier) apply([{ ...current, source: earlier.source }]);
              }}
            >
              {restore ? 'Confirm restore and autosave' : 'Restore script'}
            </Button>
          </div>
          <DiffEditor
            keepCurrentOriginalModel
            keepCurrentModifiedModel
            onMount={(editor) => {
              const models = editor.getModel();
              editor.onDidDispose(() =>
                queueMicrotask(() => {
                  models?.original.dispose();
                  models?.modified.dispose();
                }),
              );
            }}
            height="320px"
            theme={resolvedTheme === 'dark' ? 'vs-dark' : 'light'}
            original={earlier?.source || ''}
            modified={current?.source || ''}
            language="luau"
            options={{
              readOnly: true,
              renderSideBySideInlineBreakpoint: 680,
              wordWrap: 'on',
              automaticLayout: true,
              minimap: { enabled: false },
              scrollBeyondLastLine: false,
            }}
          />
          <h3 className="font-semibold">Change summary</h3>
          {summary.length ? (
            <pre className="whitespace-pre-wrap break-all text-xs">{summary.join('\n')}</pre>
          ) : (
            <p>No script changes.</p>
          )}
        </>
      )}
    </div>
  );
}
function Reference() {
  const [query, setQuery] = useState('');
  const entries = moduleApiMetadata.filter((e) =>
    (e.signature + ' ' + e.description).toLowerCase().includes(query.toLowerCase()),
  );
  return (
    <div className="space-y-3">
      <Input
        placeholder="Search functions and fields"
        aria-label="Search API"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
      {!entries.length && <p>No results.</p>}
      {entries.map((entry) => (
        <Card key={entry.signature}>
          <CardHeader className="gap-3 p-4">
            <Status variant="info">{entry.contexts.join(' / ')}</Status>
            <CardTitle className="break-words font-mono text-sm leading-6">{entry.signature}</CardTitle>
            <CardDescription>{entry.description}</CardDescription>
          </CardHeader>
          {entry.parameters && (
            <CardContent className="space-y-2 px-4 pb-4">
              {entry.parameters.map((p) => (
                <p key={p.name}>
                  <code>{p.name}</code> · {p.description}
                </p>
              ))}
            </CardContent>
          )}
        </Card>
      ))}
    </div>
  );
}
function Inspector({ active, manifest, files, open }: Props) {
  return (
    <div className="space-y-4">
      <h3 className="font-semibold">{active?.path || 'Project manifest'}</h3>
      {active && (
        <p>
          {active.kind} · {active.source.split('\n').length} lines
        </p>
      )}
      {['capabilities', 'dependencies', 'entrypoints'].map((key) => (
        <Card key={key}>
          <CardHeader className="p-4">
            <CardTitle className="capitalize">{key}</CardTitle>
          </CardHeader>
          <CardContent className="px-4 pb-4">
            <pre className="whitespace-pre-wrap break-all text-xs">{JSON.stringify(manifest[key] ?? [], null, 2)}</pre>
          </CardContent>
        </Card>
      ))}
      <h3 className="font-semibold">Function definitions</h3>
      {files.map((file) =>
        file.source.split('\n').map((line, i) =>
          /^\s*(?:local\s+)?function\s+\w+/.test(line) ? (
            <Button
              type="button"
              key={file.id + i}
              variant="ghost"
              className="max-w-full truncate"
              onClick={() => open(file, i + 1)}
            >
              {file.path} · {i + 1} · {line.trim()}
            </Button>
          ) : null,
        ),
      )}
    </div>
  );
}
function Readiness({ issues, covers, files, name, version, entry, description, validate, open }: Props) {
  const [report, setReport] = useState<Awaited<ReturnType<Props['validate']>>>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const checks: [string, boolean][] = [
    ['Module name', !!name.trim()],
    ['Version format', MODULE_VERSION_PATTERN.test(version)],
    ['Server entrypoint', entry?.kind === 'server_script'],
    ['No editor errors in checked scripts', !issues.length],
    ['Cover image (recommended)', covers > 0],
    ['Listing description (recommended)', !!description?.trim()],
  ];
  return (
    <div className="space-y-5">
      <Card>
        <CardHeader>
          <CardTitle>Draft checklist</CardTitle>
          <CardDescription>Check metadata before running the server validator.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {issues.map((issue, i) => (
            <Button
              key={i}
              type="button"
              variant="outline"
              className="h-auto max-w-full whitespace-normal text-left"
              onClick={() => {
                const file = files.find((f) => f.path === issue.file);
                if (file) open(file, issue.line);
              }}
            >
              {issue.file} · Line {issue.line} · {issue.message}
            </Button>
          ))}
          {checks.map(([label, ok]) => (
            <div key={label} className="flex items-center justify-between gap-2">
              <span>{label}</span>
              <Status variant={ok ? 'success' : 'warning'}>
                {ok ? <CircleCheck /> : <CircleAlert />}
                {ok ? 'Ready' : 'Review'}
              </Status>
            </div>
          ))}
        </CardContent>
      </Card>
      <Button
        type="button"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          setError('');
          setReport(undefined);
          try {
            setReport(await validate());
          } catch (e) {
            setError(String(e));
          } finally {
            setBusy(false);
          }
        }}
      >
        <ListChecks />
        {busy ? 'Checking…' : 'Save and validate'}
      </Button>
      <p className="text-muted-foreground">
        Saves project files and checks the saved revision without submitting it for review.
      </p>
      {error && <p role="alert">{error}</p>}
      {report && (
        <Card>
          <CardHeader>
            <CardTitle>Server validation</CardTitle>
            <Status variant={report.ready ? 'success' : 'error'}>
              {report.ready ? 'No blocking errors' : 'Changes needed'}
            </Status>
          </CardHeader>
          <CardContent>
            {report.problems.map((p, i) => {
              const file = files.find((f) => f.path === p.file);
              return (
                <Button
                  key={i}
                  type="button"
                  variant="ghost"
                  className="h-auto whitespace-normal text-left"
                  disabled={!file}
                  onClick={() => file && open(file)}
                >
                  {p.severity} · {p.file} {p.message}
                </Button>
              );
            })}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
