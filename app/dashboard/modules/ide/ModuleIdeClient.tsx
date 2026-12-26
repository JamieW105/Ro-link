'use client';

import { ModuleTools } from '@/components/dashboard/ide/ModuleTools';
import { eventSnippet, toolNames, type Tool, type Script, type Snapshot } from '@/components/dashboard/ide/tools';
import { BookOpen, Columns2, History, ListChecks, SlidersHorizontal, Scan, FileSearch } from 'lucide-react';
import Link from 'next/link';

import { useDashboardFeedback } from '@/components/dashboard/DashboardFeedback';
import { PageIcon } from '@/components/dashboard/PageIcon';
import { ThemeToggle } from '@/components/dashboard/ThemeToggle';
import { ModuleCoverEditor } from '@/components/creator/ModuleCoverEditor';
import { Checkbox } from '@/components/ui/checkbox';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Select } from '@/components/ui/select';
import { Status } from '@/components/ui/status';
import { Switch } from '@/components/ui/switch';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
  DialogHeader,
  DialogFooter,
} from '@/components/ui/dialog';
import { moduleCategoryOptions } from '@/lib/moduleCategories';
import {
  ArrowLeft,
  PanelLeft,
  ChevronDown,
  ChevronUp,
  Search,
  Terminal,
  CircleCheck,
  CloudUpload,
  Ellipsis,
  Plus,
  Boxes,
  FileCode2,
  FileJson,
  Folder,
  FolderOpen,
  Play,
  Save,
  Server,
  Settings2,
  Trash2,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import ModuleIdeEditor, { type IdeDiagnostic } from '@/components/dashboard/ModuleIdeEditor';
import { getNewModuleScriptSource, normalizeModuleScriptPath } from '@/lib/moduleFileRules';
import { isModuleVersionGreater, MODULE_VERSION_PATTERN, suggestNextModuleVersion } from '@/lib/moduleVersions';

type ModuleFileKind = 'folder' | 'server_script' | 'client_script' | 'shared_module' | 'ui' | 'manifest';
type ModuleSummary = {
  id: string;
  slug: string;
  name: string;
  description: string;
  cover_images?: string[];
  version: string;
  category: string;
  status: string;
  updated_at: string;
  published_at?: string | null;
};
type ProjectFile = {
  id: string;
  path: string;
  name: string;
  kind: ModuleFileKind;
  sourceCode: string | null;
  uiTree: unknown;
  revision: number;
  createdAt: string;
  updatedAt: string;
};
type ProjectProblem = {
  severity: 'error' | 'warning';
  file?: string;
  line?: number;
  column?: number;
  message: string;
  code: string;
};
type ProjectResponse = {
  module: {
    id: string;
    slug: string;
    name: string;
    description: string;
    coverImages: string[];
    version: string;
    status: string;
    createdAt: string;
    updatedAt: string;
    publishedAt: string | null;
  };
  project: {
    formatVersion: number;
    revision: number;
    publishedRevision: number | null;
    requiredRuntimeVersion: string;
    manifest: Record<string, unknown>;
    createdAt: string;
    updatedAt: string;
  };
  files: ProjectFile[];
};
type Draft = {
  value: string;
  revision: number;
  dirty: boolean;
  status: 'saved' | 'dirty' | 'saving' | 'failed' | 'conflict';
};
type StudioNode = {
  id: string;
  parentId?: string;
  name: string;
  className: string;
  path: string;
  hasChildren?: boolean;
  isScript?: boolean;
  children?: StudioNode[];
};
type StudioScript = {
  instanceId: string;
  path: string;
  name: string;
  className: string;
  source: string;
  revision: string;
  dirty: boolean;
  saving?: boolean;
};
type SyncLog = {
  id: string;
  time: string;
  message: string;
  channel: 'output' | 'studio';
  tone?: 'error' | 'success' | 'normal';
};
type BridgeEvent = {
  id: number;
  type: string;
  requestId?: string;
  revision?: string;
  payload: Record<string, unknown>;
};
type PublishCheck = {
  ready: boolean;
  problems: ProjectProblem[];
  summary: { scripts: number; uiRoots: number; warnings: number; errors: number };
};
type Conflict = {
  kind: 'project' | 'studio';
  title: string;
  fileId?: string;
  browserSource: string;
  serverSource: string;
  serverRevision: number | string;
};
type UpdateVersionPrompt = { currentVersion: string; value: string; error: string };

class ApiError extends Error {
  status: number;
  payload: Record<string, unknown>;
  constructor(message: string, status: number, payload: Record<string, unknown>) {
    super(message);
    this.status = status;
    this.payload = payload;
  }
}

const api = async <T,>(url: string, init?: RequestInit): Promise<T> => {
  const response = await fetch(url, {
    ...init,
    headers: { 'Content-Type': 'application/json', ...(init?.headers || {}) },
    cache: 'no-store',
  });
  const payload = (await response.json().catch(() => ({}))) as Record<string, unknown>;
  if (!response.ok)
    throw new ApiError(String(payload.error || `Request failed (${response.status})`), response.status, payload);
  return payload as T;
};

const dirname = (path: string) => (path.includes('/') ? path.slice(0, path.lastIndexOf('/')) : '');

function fileIcon(file: ProjectFile, open = false) {
  if (file.kind === 'folder')
    return open ? (
      <FolderOpen className="h-3.5 w-3.5 text-muted-foreground" />
    ) : (
      <Folder className="h-3.5 w-3.5 text-muted-foreground" />
    );
  if (file.kind === 'manifest') return <FileJson className="h-3.5 w-3.5 text-muted-foreground" />;
  if (file.kind === 'ui') return <Boxes className="h-3.5 w-3.5 text-muted-foreground" />;
  if (file.kind === 'server_script') return <Server className="h-3.5 w-3.5 text-muted-foreground" />;
  if (file.kind === 'client_script') return <Play className="h-3.5 w-3.5 text-muted-foreground" />;
  return <FileCode2 className="h-3.5 w-3.5 text-muted-foreground" />;
}

function mergeStudioNode(roots: StudioNode[], event: BridgeEvent) {
  const incoming = event.payload as unknown as StudioNode;
  const remove = (items: StudioNode[]): StudioNode[] =>
    items
      .filter((item) => item.id !== incoming.id)
      .map((item) => ({ ...item, children: item.children ? remove(item.children) : item.children }));
  const attach = (items: StudioNode[]): StudioNode[] =>
    items.map((item) =>
      item.id === incoming.parentId
        ? {
            ...item,
            hasChildren: true,
            children: [...(item.children || []).filter((child) => child.id !== incoming.id), incoming],
          }
        : { ...item, children: item.children ? attach(item.children) : item.children },
    );
  if (event.type === 'tree.instanceDeleted') return remove(roots);
  if (event.type === 'tree.instanceCreated' || event.type === 'tree.instanceMoved')
    return incoming.parentId ? attach(remove(roots)) : [...remove(roots), incoming];
  const walk = (items: StudioNode[]): StudioNode[] =>
    items.map((item) =>
      item.id === incoming.id
        ? { ...item, ...incoming, children: incoming.children ?? item.children }
        : { ...item, children: item.children ? walk(item.children) : item.children },
    );
  return walk(roots);
}

function replaceStudioChildren(roots: StudioNode[], id: string, children: StudioNode[]): StudioNode[] {
  return roots.map((item) =>
    item.id === id
      ? { ...item, children }
      : { ...item, children: item.children ? replaceStudioChildren(item.children, id, children) : item.children },
  );
}

function UiTree({ value, depth = 0 }: { value: unknown; depth?: number }) {
  if (!value || typeof value !== 'object') return null;
  const node = value as {
    name?: string;
    className?: string;
    children?: unknown[];
    properties?: Record<string, unknown>;
  };
  return (
    <div className={depth ? 'ml-4 border-l border-border pl-2' : ''}>
      <div className="flex h-7 items-center gap-2 text-xs text-muted-foreground">
        <Boxes className="h-3.5 w-3.5 text-muted-foreground" />
        <span>{node.name || 'UI object'}</span>
        <span className="text-xs text-muted-foreground">{node.className || 'Instance'}</span>
      </div>
      {(node.children || []).map((child, index) => (
        <UiTree key={index} value={child} depth={depth + 1} />
      ))}
    </div>
  );
}

export default function ModuleIdeClient() {
  const { prompt, confirm } = useDashboardFeedback();
  const [covers, setCovers] = useState<string[]>([]);
  const [uploading, setUploading] = useState(false);
  const [newProject, setNewProject] = useState(false);
  const [creating, setCreating] = useState(false);
  const [title, setTitle] = useState('');
  const [modules, setModules] = useState<ModuleSummary[]>([]);
  const [moduleId, setModuleId] = useState('');
  const [project, setProjectState] = useState<ProjectResponse | null>(null);
  const projectRef = useRef<ProjectResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [tabs, setTabs] = useState<string[]>([]);
  const [activeTab, setActiveTab] = useState('');
  const [drafts, setDraftsState] = useState<Record<string, Draft>>({});
  const draftsRef = useRef<Record<string, Draft>>({});
  const saveOperationsRef = useRef<Map<string, Promise<boolean>>>(new Map());
  const [expanded, setExpanded] = useState<Set<string>>(new Set(['Server', 'Client', 'Shared', 'UI']));
  const [selectedFileId, setSelectedFileId] = useState('');
  const [fileSearch, setFileSearch] = useState('');
  const [newItem, setNewItem] = useState<{ kind: ModuleFileKind; name: string } | null>(null);
  const [actions, setActions] = useState<ProjectFile | null>(null);
  const [diagnostics, setDiagnostics] = useState<Record<string, IdeDiagnostic[]>>({});
  const [serverProblems, setServerProblems] = useState<ProjectProblem[]>([]);
  const [logs, setLogs] = useState<SyncLog[]>([]);
  const [bottomTab, setBottomTab] = useState<'problems' | 'output' | 'studio'>('problems');
  const [contrast, setContrast] = useState(false);
  const [shortcut, setShortcut] = useState<Tool>('Run module tests');
  const lastCheckpoint = useRef(0);
  useEffect(() => {
    setContrast(localStorage.getItem('rolink-ide-contrast') === 'true');
    const saved = localStorage.getItem('rolink-ide-shortcut');
    const match = toolNames.find((name) => name === saved);
    if (match) setShortcut(match);
  }, []);
  const [tool, setTool] = useState<Tool | null>(null);
  const [splitId, setSplitId] = useState('');
  const [jump, setJump] = useState<{ path: string; line: number }>();
  const [checkpoints, setCheckpoints] = useState<Snapshot[]>([]);
  const [filesVisible, setFilesVisible] = useState(true);
  const [diagnosticsVisible, setDiagnosticsVisible] = useState(true);
  const [compactLayout, setCompactLayout] = useState(false);
  const [leftWidth, setLeftWidth] = useState(286);
  const [bottomHeight, setBottomHeight] = useState(150);
  const [error, setError] = useState('');
  const [pairing, setPairing] = useState<{ code: string; expiresAt: string } | null>(null);
  const [connected, setConnected] = useState(false);
  const [studioRoots, setStudioRoots] = useState<StudioNode[]>([]);
  const [studioScript, setStudioScript] = useState<StudioScript | null>(null);
  const [conflict, setConflict] = useState<Conflict | null>(null);
  const [creatorTerms, setCreatorTerms] = useState(false);
  const [useTerms, setUseTerms] = useState(false);
  const [publishCheck, setPublishCheck] = useState<PublishCheck | null>(null);
  const [publishing, setPublishing] = useState(false);
  const [updateVersionPrompt, setUpdateVersionPrompt] = useState<UpdateVersionPrompt | null>(null);
  const [quickMode, setQuickMode] = useState<'files' | 'commands' | null>(null);
  const [quickQuery, setQuickQuery] = useState('');
  const [moduleInfoOpen, setModuleInfoOpen] = useState(false);
  const [moduleInfo, setModuleInfo] = useState({ title: '', category: 'General', description: '' });
  const [moduleVisibility, setModuleVisibility] = useState<'PRIVATE' | 'PUBLISHED'>('PRIVATE');
  const [moduleInfoError, setModuleInfoError] = useState('');
  const [moduleInfoSaving, setModuleInfoSaving] = useState(false);
  const [moduleDeleteConfirmOpen, setModuleDeleteConfirmOpen] = useState(false);
  const [moduleDeleting, setModuleDeleting] = useState(false);
  const [moduleDeleteError, setModuleDeleteError] = useState('');
  const [moduleName, setModuleNameState] = useState('');
  const [moduleNameStatus, setModuleNameStatus] = useState<'saved' | 'dirty' | 'saving' | 'failed'>('saved');
  const moduleNameRef = useRef('');
  const moduleNameSaveRef = useRef<Promise<boolean> | null>(null);
  const cursorRef = useRef(0);
  const [studioRequest, setStudioRequest] = useState('');
  const studioRequestRef = useRef('');
  const pendingSave = useRef<{ id: string; source: string } | null>(null);
  const activeTabRef = useRef(activeTab);
  const tabsRef = useRef(tabs);
  const studioScriptRef = useRef(studioScript);

  const setProject = useCallback(
    (next: ProjectResponse | null | ((current: ProjectResponse | null) => ProjectResponse | null)) => {
      const value = typeof next === 'function' ? next(projectRef.current) : next;
      projectRef.current = value;
      setProjectState(value);
    },
    [],
  );
  const setDrafts = useCallback(
    (next: Record<string, Draft> | ((current: Record<string, Draft>) => Record<string, Draft>)) => {
      const value = typeof next === 'function' ? next(draftsRef.current) : next;
      draftsRef.current = value;
      setDraftsState(value);
    },
    [],
  );
  useEffect(() => {
    activeTabRef.current = activeTab;
  }, [activeTab]);
  useEffect(() => {
    tabsRef.current = tabs;
  }, [tabs]);
  useEffect(() => {
    studioScriptRef.current = studioScript;
  }, [studioScript]);

  const log = useCallback(
    (message: string, channel: SyncLog['channel'] = 'output', tone: SyncLog['tone'] = 'normal') => {
      setLogs((items) => [
        ...items.slice(-150),
        { id: crypto.randomUUID(), time: new Date().toLocaleTimeString(), message, channel, tone },
      ]);
    },
    [],
  );

  const loadModules = useCallback(async () => {
    const result = await api<{ modules: ModuleSummary[] }>('/api/dashboard/modules/ide');
    setModules(result.modules);
    return result.modules;
  }, []);

  const openProjectFile = useCallback(
    (file: ProjectFile) => {
      if (file.kind === 'folder') {
        setExpanded((current) => {
          const next = new Set(current);
          if (next.has(file.path)) next.delete(file.path);
          else next.add(file.path);
          return next;
        });
        return;
      }
      const key = `project:${file.id}`;
      setTabs((current) => (current.includes(key) ? current : [...current, key]));
      setActiveTab(key);
      setSelectedFileId(file.id);
      if (file.kind !== 'ui')
        setDrafts((current) =>
          current[file.id]
            ? current
            : {
                ...current,
                [file.id]: { value: file.sourceCode || '', revision: file.revision, dirty: false, status: 'saved' },
              },
        );
    },
    [setDrafts],
  );

  const loadProject = useCallback(
    async (id = moduleId, preserveDirty = true) => {
      if (!id) {
        setProject(null);
        setLoading(false);
        return;
      }
      setLoading(true);
      try {
        const result = await api<ProjectResponse>(`/api/dashboard/modules/ide/${id}`);
        setProject(result);
        moduleNameRef.current = result.module.name;
        setModuleNameState(result.module.name);
        setModuleNameStatus('saved');
        setDrafts((current) => {
          const next: Record<string, Draft> = {};
          for (const file of result.files) {
            if (file.kind === 'folder' || file.kind === 'ui') continue;
            const existing = current[file.id];
            next[file.id] =
              preserveDirty && existing?.dirty
                ? existing
                : { value: file.sourceCode || '', revision: file.revision, dirty: false, status: 'saved' };
          }
          return next;
        });
        const storedTabs = JSON.parse(localStorage.getItem(`rolink-ide-tabs:${id}`) || '[]') as string[];
        const valid = new Set(
          result.files.filter((file) => file.kind !== 'folder').map((file) => `project:${file.id}`),
        );
        const restored = storedTabs.filter((key) => valid.has(key));
        if (!tabsRef.current.length && !activeTabRef.current) {
          const first =
            result.files.find(
              (file) => file.path === (result.project.manifest.entrypoints as { server?: string })?.server,
            ) || result.files.find((file) => file.kind !== 'folder');
          if (restored.length) {
            setTabs(restored);
            setActiveTab(restored[0]);
          } else if (first) openProjectFile(first);
        }
      } catch (reason) {
        setError(reason instanceof Error ? reason.message : 'Module project failed to load.');
      } finally {
        setLoading(false);
      }
    },
    [moduleId, openProjectFile, setDrafts, setProject],
  );

  useEffect(() => {
    const preferences = JSON.parse(localStorage.getItem('rolink-module-ide-preferences') || '{}') as Record<
      string,
      unknown
    >;
    if (typeof preferences.leftWidth === 'number') setLeftWidth(Math.min(420, Math.max(220, preferences.leftWidth)));
    if (typeof preferences.bottomHeight === 'number')
      setBottomHeight(Math.min(360, Math.max(120, preferences.bottomHeight)));
    void loadModules()
      .then((rows) => {
        const query = new URLSearchParams(window.location.search);
        const queryId = query.get('module');

        if (query.has('new')) {
          setNewProject(true);
          setLoading(false);
          return;
        }
        if (queryId && !rows.some((row) => row.id === queryId)) {
          setError('Module not found.');
          setLoading(false);
          return;
        }
        if (!rows.length) setLoading(false);
        const savedId = localStorage.getItem('rolink-module-ide-last-module');
        setModuleId([queryId, savedId].find((id) => id && rows.some((row) => row.id === id)) || rows[0]?.id || '');
      })
      .catch((reason) => {
        setLoading(false);
        setError(reason.message);
      });
  }, [loadModules]);
  useEffect(() => {
    const media = window.matchMedia('(max-width: 1023px)');
    const update = () => setCompactLayout(media.matches);
    update();
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);

  useEffect(() => {
    localStorage.setItem('rolink-module-ide-preferences', JSON.stringify({ leftWidth, bottomHeight }));
  }, [bottomHeight, leftWidth]);
  useEffect(() => {
    if (!moduleId) return;
    localStorage.setItem('rolink-module-ide-last-module', moduleId);
    lastCheckpoint.current = 0;
    setCheckpoints([]);
    setSplitId('');
    setJump(undefined);
    setTool(null);
    setTabs([]);
    setActiveTab('');
    setDiagnostics({});
    setServerProblems([]);
    setStudioScript(null);
    void loadProject(moduleId, false);
  }, [loadProject, moduleId]);
  useEffect(() => {
    if (!moduleId) return;
    localStorage.setItem(
      `rolink-ide-tabs:${moduleId}`,
      JSON.stringify(tabs.filter((key) => key.startsWith('project:'))),
    );
  }, [moduleId, tabs]);

  const selectedModule = modules.find((item) => item.id === moduleId);
  const isModuleUpdate = Boolean(
    project?.project.publishedRevision ||
    project?.module.publishedAt ||
    selectedModule?.published_at ||
    selectedModule?.status === 'PUBLISHED',
  );
  const canChangeMarketplaceVisibility = Boolean(
    (project?.module.publishedAt || project?.module.status === 'PUBLISHED') &&
    (project?.module.status === 'DRAFT' || project?.module.status === 'PUBLISHED'),
  );
  const selectedFile = project?.files.find((file) => file.id === selectedFileId) || null;
  const activeProjectId = activeTab.startsWith('project:') ? activeTab.slice(8) : '';
  const activeFile = project?.files.find((file) => file.id === activeProjectId) || null;
  const activeDraft = activeFile ? drafts[activeFile.id] : null;
  const scripts = useMemo(
    () =>
      project?.files
        .filter((f) => ['server_script', 'client_script', 'shared_module'].includes(f.kind))
        .map((f) => ({ id: f.id, path: f.path, kind: f.kind, source: drafts[f.id]?.value ?? f.sourceCode ?? '' })) ||
      [],
    [drafts, project],
  );
  const activeScript = scripts.find((f) => f.id === activeProjectId);
  const second = activeScript && scripts.find((f) => f.id === splitId && f.id !== activeProjectId);
  const entry = scripts.find((f) => f.path === (project?.project.manifest.entrypoints as { server?: string })?.server);
  const checkpoint = (name: string) => setCheckpoints((old) => [{ name, files: scripts }, ...old].slice(0, 12));
  const focus = () => {
    const visible = !filesVisible && !diagnosticsVisible;
    setFilesVisible(visible);
    setDiagnosticsVisible(visible);
  };
  const openScript = (file: Script, line?: number) => {
    const target = project?.files.find((item) => item.id === file.id);
    if (!target) return;
    setTool(null);
    if (file.id === splitId) setSplitId('');
    setJump(line ? { path: file.path, line } : undefined);
    openProjectFile(target);
  };
  function applyScripts(updates: Script[]) {
    if (!updates.length) return;
    if (updates.some((file) => !drafts[file.id] || drafts[file.id].status === 'conflict')) {
      setTool(null);
      setError('Resolve script conflicts before applying changes.');
      return;
    }
    lastCheckpoint.current = Date.now();
    checkpoint('Before edit · ' + new Date().toLocaleTimeString());
    setDrafts((current) => {
      const next = { ...current };
      for (const file of updates)
        next[file.id] = { ...current[file.id], value: file.source, dirty: true, status: 'dirty' };
      return next;
    });
    openScript(updates[0]);
    void saveAll();
  }
  const hasDirty = Object.values(drafts).some((draft) => draft.dirty) || Boolean(studioScript?.dirty);

  useEffect(() => {
    const protect = (event: BeforeUnloadEvent) => {
      if (hasDirty) {
        event.preventDefault();
        event.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', protect);
    return () => window.removeEventListener('beforeunload', protect);
  }, [hasDirty]);

  const saveProjectFileOnce = useCallback(
    async (fileId: string) => {
      const currentProject = projectRef.current;
      const file = currentProject?.files.find((item) => item.id === fileId);
      const draft = draftsRef.current[fileId];
      if (!currentProject || !file || !draft?.dirty) return true;
      const value = draft.value;
      if (Date.now() - lastCheckpoint.current > 60000) {
        lastCheckpoint.current = Date.now();
        const files = currentProject.files
          .filter((f) => ['server_script', 'client_script', 'shared_module'].includes(f.kind))
          .map((f) => ({ id: f.id, path: f.path, kind: f.kind, source: f.sourceCode || '' }));
        setCheckpoints((old) =>
          [{ name: 'Auto · Revision ' + currentProject.project.revision, files }, ...old].slice(0, 12),
        );
      }
      setDrafts((current) => ({ ...current, [fileId]: { ...current[fileId], status: 'saving' } }));
      try {
        let nextFileRevision = draft.revision + 1;
        let projectRevision = currentProject.project.revision;
        if (file.kind === 'manifest') {
          let manifest: Record<string, unknown>;
          try {
            manifest = JSON.parse(value) as Record<string, unknown>;
          } catch {
            throw new Error('module.json is not valid JSON. Fix it before saving.');
          }
          const result = await api<{ manifest: Record<string, unknown>; projectRevision: number }>(
            `/api/dashboard/modules/ide/${moduleId}/manifest`,
            { method: 'PATCH', body: JSON.stringify({ manifest, expectedRevision: currentProject.project.revision }) },
          );
          projectRevision = result.projectRevision;
          setProject((current) =>
            current
              ? {
                  ...current,
                  module: {
                    ...current.module,
                    name: String(result.manifest.name || current.module.name),
                    version: String(result.manifest.version || current.module.version),
                    description: String(result.manifest.description || current.module.description),
                  },
                  project: { ...current.project, manifest: result.manifest, revision: result.projectRevision },
                  files: current.files.map((item) =>
                    item.id === fileId ? { ...item, sourceCode: value, revision: nextFileRevision } : item,
                  ),
                }
              : current,
          );
          void loadModules().catch(() => undefined);
        } else {
          const result = await api<{ file: { revision?: number }; projectRevision: number }>(
            `/api/dashboard/modules/ide/${moduleId}/files`,
            {
              method: 'POST',
              body: JSON.stringify({
                action: 'update',
                id: fileId,
                expectedRevision: draft.revision,
                sourceCode: value,
              }),
            },
          );
          nextFileRevision = Number(result.file?.revision || nextFileRevision);
          projectRevision = Number(result.projectRevision || projectRevision);
          setProject((current) =>
            current
              ? {
                  ...current,
                  project: { ...current.project, revision: projectRevision },
                  files: current.files.map((item) =>
                    item.id === fileId
                      ? { ...item, sourceCode: value, revision: nextFileRevision, updatedAt: new Date().toISOString() }
                      : item,
                  ),
                }
              : current,
          );
        }
        setDrafts((current) => ({
          ...current,
          [fileId]: {
            ...current[fileId],
            revision: nextFileRevision,
            dirty: current[fileId]?.value !== value,
            status: current[fileId]?.value === value ? 'saved' : 'dirty',
          },
        }));
        log(`${file.path} saved as draft.`, 'output', 'success');
        return true;
      } catch (reason) {
        if (reason instanceof ApiError && reason.status === 409) {
          const current = reason.payload.conflict as Record<string, unknown> | undefined;
          const returnedProject = reason.payload.project as ProjectResponse | undefined;
          const serverFile = returnedProject?.files.find((item) => item.id === fileId);
          setConflict({
            kind: 'project',
            title: file.path,
            fileId,
            browserSource: value,
            serverSource: String(current?.source_code ?? serverFile?.sourceCode ?? ''),
            serverRevision: Number(current?.revision ?? serverFile?.revision ?? draft.revision),
          });
          setDrafts((items) => ({ ...items, [fileId]: { ...items[fileId], status: 'conflict' } }));
          log(`${file.path} has a server revision conflict.`, 'output', 'error');
        } else {
          const message = reason instanceof Error ? reason.message : 'File save failed.';
          setDrafts((items) => ({ ...items, [fileId]: { ...items[fileId], status: 'failed' } }));
          setError(message);
          log(`${file.path}: ${message}`, 'output', 'error');
        }
        return false;
      }
    },
    [loadModules, log, moduleId, setDrafts, setProject],
  );

  const saveProjectFile = useCallback(
    (fileId: string) => {
      const activeSave = saveOperationsRef.current.get(fileId);
      if (activeSave) return activeSave;

      const operation = (async () => {
        // Keep one request per file in flight. If the user types while that
        // request is running, save the newer value with the revision returned
        // by the first request instead of sending two stale revisions at once.
        while (draftsRef.current[fileId]?.dirty) {
          if (!(await saveProjectFileOnce(fileId))) return false;
        }
        return true;
      })();

      saveOperationsRef.current.set(fileId, operation);
      void operation.finally(() => {
        if (saveOperationsRef.current.get(fileId) === operation) saveOperationsRef.current.delete(fileId);
      });
      return operation;
    },
    [saveProjectFileOnce],
  );

  const saveAll = useCallback(async () => {
    for (const [id, draft] of Object.entries(draftsRef.current))
      if (draft.dirty && !(await saveProjectFile(id))) return false;
    return true;
  }, [saveProjectFile]);

  const saveModuleName = useCallback(() => {
    if (moduleNameSaveRef.current) return moduleNameSaveRef.current;

    const operation = (async () => {
      while (projectRef.current && moduleNameRef.current.trim() !== projectRef.current.module.name) {
        const title = moduleNameRef.current.trim();
        if (!title) return false;
        setModuleNameStatus('saving');
        if (!(await saveAll())) {
          setModuleNameStatus('failed');
          return false;
        }

        const currentProject = projectRef.current;
        if (!currentProject) return false;
        try {
          const result = await api<{ manifest: Record<string, unknown>; projectRevision: number }>(
            `/api/dashboard/modules/ide/${moduleId}/manifest`,
            {
              method: 'PATCH',
              body: JSON.stringify({
                manifest: { ...currentProject.project.manifest, name: title },
                expectedRevision: currentProject.project.revision,
              }),
            },
          );
          setProject((current) =>
            current
              ? {
                  ...current,
                  module: { ...current.module, name: String(result.manifest.name) },
                  project: { ...current.project, manifest: result.manifest, revision: result.projectRevision },
                }
              : current,
          );
          setModules((current) =>
            current.map((item) => (item.id === moduleId ? { ...item, name: String(result.manifest.name) } : item)),
          );
          setModuleNameStatus(moduleNameRef.current.trim() === title ? 'saved' : 'dirty');
          log(`Module renamed to ${title}.`, 'output', 'success');
        } catch (reason) {
          setModuleNameStatus('failed');
          setError(reason instanceof Error ? reason.message : 'Module name failed to save.');
          return false;
        }
      }
      return true;
    })();

    moduleNameSaveRef.current = operation;
    void operation.finally(() => {
      if (moduleNameSaveRef.current === operation) moduleNameSaveRef.current = null;
    });
    return operation;
  }, [log, moduleId, saveAll, setProject]);

  useEffect(() => {
    if (!project || !moduleName.trim() || moduleName.trim() === project.module.name) return;
    const timer = window.setTimeout(() => {
      void saveModuleName();
    }, 800);
    return () => window.clearTimeout(timer);
  }, [moduleName, project, saveModuleName]);

  const openModuleInfo = useCallback(() => {
    const currentModule = projectRef.current?.module;
    if (!currentModule) return;
    const currentCategory = modules.find((item) => item.id === currentModule.id)?.category;
    setModuleInfo({
      title: currentModule.name,
      category: currentCategory || 'General',
      description: currentModule.description,
    });
    setModuleVisibility(currentModule.status === 'PUBLISHED' ? 'PUBLISHED' : 'PRIVATE');
    setCovers(currentModule.coverImages || []);
    setModuleInfoError('');
    setModuleInfoOpen(true);
  }, [modules]);
  const saveModuleInfo = useCallback(async () => {
    const title = moduleInfo.title.trim();
    if (!title || uploading || moduleInfoSaving) return;
    setModuleInfoSaving(true);
    setModuleInfoError('');
    try {
      if (!(await saveAll())) return;
      const currentProject = projectRef.current;
      if (!currentProject) return;
      const result = await api<{ manifest: Record<string, unknown>; projectRevision: number }>(
        `/api/dashboard/modules/ide/${moduleId}/manifest`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            manifest: { ...currentProject.project.manifest, name: title, description: moduleInfo.description },
            ...(moduleInfo.category !== selectedModule?.category ? { category: moduleInfo.category } : {}),
            coverImages: covers,
            expectedRevision: currentProject.project.revision,
          }),
        },
      );
      setProject((current) =>
        current
          ? {
              ...current,
              module: {
                ...current.module,
                name: String(result.manifest.name),
                coverImages: covers,
                description: String(result.manifest.description || ''),
              },
              project: { ...current.project, manifest: result.manifest, revision: result.projectRevision },
            }
          : current,
      );

      moduleNameRef.current = title;
      setModuleNameState(title);
      setModuleNameStatus('saved');
      if ((currentProject.module.status === 'PUBLISHED') !== (moduleVisibility === 'PUBLISHED')) {
        const visibilityResult = await api<{
          status: string;
          visibility: 'PRIVATE' | 'PUBLISHED';
          publishedAt: string | null;
          approvedVersion: string | null;
        }>(`/api/dashboard/modules/ide/${moduleId}/visibility`, {
          method: 'PATCH',
          body: JSON.stringify({ visibility: moduleVisibility }),
        });
        setProject((current) =>
          current
            ? {
                ...current,
                module: {
                  ...current.module,
                  status: visibilityResult.status,
                  publishedAt: visibilityResult.publishedAt,
                  version: visibilityResult.approvedVersion || current.module.version,
                },
              }
            : current,
        );
      }
      void loadModules().catch(() => undefined);
      setModuleInfoOpen(false);
      log('Module information saved.', 'output', 'success');
    } catch (reason) {
      const message = reason instanceof Error ? reason.message : 'Module info failed to save.';
      setModuleInfoError(message);
      setError(message);
    } finally {
      setModuleInfoSaving(false);
    }
  }, [
    loadModules,
    log,
    moduleId,
    moduleInfo,
    moduleInfoSaving,
    selectedModule?.category,
    covers,
    uploading,
    moduleVisibility,
    saveAll,
    setProject,
  ]);

  const deleteModule = useCallback(async () => {
    if (!moduleId || moduleDeleting) return;
    setModuleDeleting(true);
    setModuleDeleteError('');
    try {
      await api<{ success: true }>(`/api/dashboard/modules/ide/${moduleId}`, { method: 'DELETE' });

      const remainingModules = modules.filter((item) => item.id !== moduleId);
      const nextModuleId = remainingModules[0]?.id || '';
      setModules(remainingModules);
      setModuleDeleteConfirmOpen(false);
      setModuleInfoOpen(false);
      setProject(null);
      setDrafts({});
      setTabs([]);
      setActiveTab('');
      setSelectedFileId('');
      setModuleId(nextModuleId);
      setLoading(Boolean(nextModuleId));

      const nextUrl = new URL(window.location.href);
      if (nextModuleId) nextUrl.searchParams.set('module', nextModuleId);
      else nextUrl.searchParams.delete('module');
      window.history.replaceState({}, '', `${nextUrl.pathname}${nextUrl.search}${nextUrl.hash}`);
      if (nextModuleId) localStorage.setItem('rolink-module-ide-last-module', nextModuleId);
      else localStorage.removeItem('rolink-module-ide-last-module');
    } catch (reason) {
      setModuleDeleteError(reason instanceof Error ? reason.message : 'Module failed to delete.');
    } finally {
      setModuleDeleting(false);
    }
  }, [moduleDeleting, moduleId, modules, setDrafts, setProject]);

  useEffect(() => {
    if (!activeFile || !activeDraft?.dirty || activeDraft.status === 'conflict') return;
    const timer = window.setTimeout(() => {
      void saveProjectFile(activeFile.id);
    }, 900);
    return () => window.clearTimeout(timer);
  }, [activeDraft?.value, activeDraft?.dirty, activeDraft?.status, activeFile, saveProjectFile]);

  useEffect(() => {
    if (!splitId || splitId === activeProjectId) return;
    const draft = drafts[splitId];
    if (!draft?.dirty || draft.status !== 'dirty') return;
    const id = window.setTimeout(() => void saveProjectFile(splitId), 900);
    return () => window.clearTimeout(id);
  }, [activeProjectId, drafts, saveProjectFile, splitId]);

  const sendEvents = useCallback(
    async (
      events: Array<{ type: string; requestId?: string; revision?: string; payload?: Record<string, unknown> }>,
    ) => {
      if (!moduleId) return;
      await api(`/api/dashboard/modules/ide/${moduleId}/studio/events`, {
        method: 'POST',
        body: JSON.stringify({ events }),
      });
    },
    [moduleId],
  );

  const processEvents = useCallback(
    async (events: BridgeEvent[]) => {
      for (const event of events) {
        if (event.type === 'studio.connected') log('Connected to Studio.', 'studio', 'success');
        else if (event.type === 'tree.snapshot') {
          setStudioRoots((event.payload.roots || []) as StudioNode[]);
          log(`Received Explorer snapshot (${String(event.payload.totalNodes || 0)} nodes).`, 'studio');
        } else if (event.type === 'tree.children')
          setStudioRoots((roots) =>
            replaceStudioChildren(
              roots,
              String(event.payload.instanceId || ''),
              (event.payload.children || []) as StudioNode[],
            ),
          );
        else if (event.type.startsWith('tree.instance')) setStudioRoots((roots) => mergeStudioNode(roots, event));
        else if (event.type === 'script.contents') {
          if (event.requestId !== studioRequestRef.current) continue;
          studioRequestRef.current = '';
          setStudioRequest('');
          const next = {
            instanceId: String(event.payload.instanceId || ''),
            path: String(event.payload.path || ''),
            name: String(event.payload.name || 'Studio Script'),
            className: String(event.payload.className || 'Script'),
            source: String(event.payload.source || ''),
            revision: String(event.revision || ''),
            dirty: false,
          };
          setStudioScript(next);
          setTabs((current) => [...current.filter((key) => !key.startsWith('studio:')), `studio:${next.instanceId}`]);
          setActiveTab(`studio:${next.instanceId}`);
          log(`Opened ${next.path}.`, 'studio');
        } else if (event.type === 'script.updated') {
          const saved = pendingSave.current;
          if (!saved || saved.id !== event.requestId) continue;
          pendingSave.current = null;
          setStudioScript((current) =>
            current
              ? {
                  ...current,
                  revision: String(event.revision || current.revision),
                  dirty: current.source !== saved.source,
                  saving: false,
                }
              : current,
          );
          log('Studio script updated safely.', 'studio', 'success');
        } else if (event.type === 'script.conflict') {
          setStudioScript((current) => (current ? { ...current, saving: false } : current));
          const openedScript = studioScriptRef.current;
          setConflict({
            kind: 'studio',
            title: String(event.payload.path || openedScript?.path || 'Studio script'),
            browserSource: openedScript?.source || '',
            serverSource: String(event.payload.source || ''),
            serverRevision: String(event.revision || ''),
          });
          log('Studio rejected a stale script update.', 'studio', 'error');
        } else if (event.type === 'ui.import') {
          const roots = (event.payload.roots || []) as Array<{ name?: string }>;
          let imported = 0;
          try {
            for (const root of roots) {
              const name = String(root.name || 'ImportedUI').replace(/[^A-Za-z0-9_.-]/g, '-');
              let path = `UI/${name}`;
              let suffix = 2;
              while (projectRef.current?.files.some((file) => file.path === path)) {
                path = `UI/${name}-${suffix}`;
                suffix += 1;
              }
              await api(`/api/dashboard/modules/ide/${moduleId}/files`, {
                method: 'POST',
                body: JSON.stringify({ action: 'create', path, kind: 'ui', uiTree: root }),
              });
              imported += 1;
            }
            await sendEvents([
              { type: 'ui.importResult', requestId: event.requestId, payload: { ok: true, imported } },
            ]);
            await loadProject(moduleId, true);
            log(`Imported ${imported} UI root${imported === 1 ? '' : 's'} into UI/.`, 'studio', 'success');
          } catch (reason) {
            const message = reason instanceof Error ? reason.message : 'UI import failed.';
            await sendEvents([
              { type: 'ui.importResult', requestId: event.requestId, payload: { ok: false, imported, message } },
            ]).catch(() => undefined);
            setError(message);
            log(message, 'studio', 'error');
          }
        } else if (event.type === 'sync.error') {
          if (event.requestId === studioRequestRef.current) {
            studioRequestRef.current = '';
            setStudioRequest('');
          }
          if (event.requestId === pendingSave.current?.id) {
            pendingSave.current = null;
            setStudioScript((current) => (current ? { ...current, saving: false } : current));
          }
          const message = String(event.payload.message || 'Studio sync failed.');
          setError(message);
          log(message, 'studio', 'error');
        }
      }
    },
    [loadProject, log, moduleId, sendEvents],
  );

  useEffect(() => {
    if (!moduleId) return;
    let cancelled = false;
    cursorRef.current = 0;
    setConnected(false);
    setStudioRoots([]);
    const poll = async () => {
      while (!cancelled) {
        try {
          const payload = await api<{ connected: boolean; events: BridgeEvent[]; cursor: number }>(
            `/api/dashboard/modules/ide/${moduleId}/studio/events?cursor=${cursorRef.current}`,
          );
          if (cancelled) return;
          setConnected(payload.connected);
          if (!payload.connected) {
            studioRequestRef.current = '';
            setStudioRequest('');
            pendingSave.current = null;
            setStudioScript((current) => (current?.saving ? { ...current, saving: false } : current));
          }
          cursorRef.current = payload.cursor;
          await processEvents(payload.events || []);
        } catch (reason) {
          if (!cancelled) setError(reason instanceof Error ? reason.message : 'Studio polling failed.');
        }
        await new Promise((resolve) => window.setTimeout(resolve, 1500));
      }
    };
    void poll();
    return () => {
      cancelled = true;
    };
  }, [moduleId, processEvents]);

  const studioItems = useMemo(() => {
    const items: StudioNode[] = [];
    function collect(nodes: StudioNode[]) {
      for (const node of nodes) {
        if (node.isScript || (node.hasChildren && !node.children?.length)) items.push(node);
        if (node.children?.length) collect(node.children);
      }
    }
    collect(studioRoots);
    return items;
  }, [studioRoots]);

  async function openStudioItem(id: string) {
    const node = studioItems.find((item) => item.id === id);
    if (!node || studioRequest || studioScript?.saving) return;
    if (
      node.isScript &&
      studioScript?.dirty &&
      !(await confirm('Discard your unsaved Studio edits and open another script?'))
    )
      return;
    const requestId = crypto.randomUUID();
    if (node.isScript) {
      studioRequestRef.current = requestId;
      setStudioRequest(requestId);
    }
    try {
      await sendEvents([
        { type: node.isScript ? 'script.request' : 'tree.children', requestId, payload: { instanceId: id } },
      ]);
    } catch (reason) {
      setStudioRequest('');
      studioRequestRef.current = '';
      setError(reason instanceof Error ? reason.message : 'Could not open Studio item.');
    }
  }

  const saveStudioScript = useCallback(
    async (forceRevision?: string) => {
      if (!studioScript?.dirty || studioScript.saving) return;
      setStudioScript({ ...studioScript, saving: true });
      const requestId = crypto.randomUUID();
      pendingSave.current = { id: requestId, source: studioScript.source };
      try {
        await sendEvents([
          {
            type: 'script.update',
            requestId,
            revision: forceRevision || studioScript.revision,
            payload: { instanceId: studioScript.instanceId, source: studioScript.source },
          },
        ]);
        log(`Sent ${studioScript.path} to Studio with a revision check.`, 'studio');
      } catch (reason) {
        pendingSave.current = null;
        setStudioScript((current) => (current ? { ...current, saving: false } : current));
        setError(reason instanceof Error ? reason.message : 'Could not send Studio edits.');
      }
    },
    [log, sendEvents, studioScript],
  );

  const performFileAction = useCallback(
    async (body: Record<string, unknown>) => {
      if (!moduleId) return;
      try {
        await api(`/api/dashboard/modules/ide/${moduleId}/files`, { method: 'POST', body: JSON.stringify(body) });
        await loadProject(moduleId, true);
        log(`Explorer ${String(body.action)} completed.`, 'output', 'success');
      } catch (reason) {
        setError(reason instanceof Error ? reason.message : 'Explorer operation failed.');
      }
    },
    [loadProject, log, moduleId],
  );

  const createItem = useCallback(async () => {
    if (!newItem || !project) return;
    const baseParent =
      selectedFile?.kind === 'folder'
        ? selectedFile.path
        : selectedFile
          ? dirname(selectedFile.path)
          : newItem.kind === 'server_script'
            ? 'Server'
            : newItem.kind === 'client_script'
              ? 'Client'
              : newItem.kind === 'shared_module'
                ? 'Shared'
                : '';
    const name = newItem.name.trim().replace(/[\\/]/g, '-');
    if (!name) return;
    const rawPath = baseParent ? `${baseParent}/${name}` : name;
    const path = normalizeModuleScriptPath(rawPath, newItem.kind);
    const sourceCode = ['server_script', 'client_script', 'shared_module'].includes(newItem.kind)
      ? getNewModuleScriptSource(newItem.kind as 'server_script' | 'client_script' | 'shared_module')
      : null;
    await performFileAction({ action: 'create', path, kind: newItem.kind, sourceCode });
    setNewItem(null);
    setExpanded((current) => new Set(current).add(baseParent));
  }, [newItem, performFileAction, project, selectedFile]);

  const renameFile = useCallback(
    async (file: ProjectFile) => {
      const name = (await prompt(`Rename ${file.name}`, file.name))?.trim();
      if (!name || name === file.name) return;
      const parent = dirname(file.path);
      void performFileAction({ action: 'rename', id: file.id, path: parent ? `${parent}/${name}` : name });
    },
    [prompt, performFileAction],
  );
  const duplicateFile = useCallback(
    async (file: ProjectFile) => {
      const extensionIndex = file.name.indexOf('.');
      const suggested =
        extensionIndex > 0
          ? `${file.name.slice(0, extensionIndex)} Copy${file.name.slice(extensionIndex)}`
          : `${file.name} Copy`;
      const name = (await prompt(`Duplicate ${file.name} as`, suggested))?.trim();
      if (!name) return;
      const parent = dirname(file.path);
      void performFileAction({ action: 'duplicate', id: file.id, path: parent ? `${parent}/${name}` : name });
    },
    [prompt, performFileAction],
  );
  const deleteFile = useCallback(
    async (file: ProjectFile) => {
      if (!(await confirm(`Delete ${file.path}${file.kind === 'folder' ? ' and everything inside it' : ''}?`))) return;
      setTabs((current) => current.filter((key) => key !== `project:${file.id}`));
      void performFileAction({ action: 'delete', path: file.path });
    },
    [confirm, performFileAction],
  );

  const flatFiles = useMemo(() => {
    if (!project) return [] as Array<{ file: ProjectFile; depth: number }>;
    if (fileSearch.trim())
      return project.files
        .filter((file) => file.path.toLowerCase().includes(fileSearch.toLowerCase()))
        .map((file) => ({ file, depth: Math.min(4, file.path.split('/').length - 1) }));
    const byParent = new Map<string, ProjectFile[]>();
    for (const file of project.files) {
      const parent = dirname(file.path);
      byParent.set(parent, [...(byParent.get(parent) || []), file]);
    }
    const result: Array<{ file: ProjectFile; depth: number }> = [];
    const walk = (parent: string, depth: number) => {
      const children = (byParent.get(parent) || []).sort(
        (a, b) => Number(b.kind === 'folder') - Number(a.kind === 'folder') || a.name.localeCompare(b.name),
      );
      for (const file of children) {
        result.push({ file, depth });
        if (file.kind === 'folder' && expanded.has(file.path)) walk(file.path, depth + 1);
      }
    };
    walk('', 0);
    return result;
  }, [expanded, fileSearch, project]);

  const closeTab = useCallback(
    async (key: string) => {
      if (key.startsWith('project:')) {
        const id = key.slice(8);
        if (draftsRef.current[id]?.dirty && !(await confirm('This file has unsaved changes. Close it anyway?'))) return;
      } else if (studioScript?.dirty && !(await confirm('This Studio script has unsaved changes. Close it anyway?')))
        return;
      if (key.startsWith('studio:')) setStudioScript(null);
      setTabs((current) => {
        const index = current.indexOf(key);
        const next = current.filter((item) => item !== key);
        if (activeTabRef.current === key) setActiveTab(next[Math.max(0, index - 1)] || '');
        return next;
      });
    },
    [confirm, studioScript?.dirty],
  );

  const validateForPublish = useCallback(async () => {
    try {
      const check = await api<PublishCheck>(`/api/dashboard/modules/ide/${moduleId}/validate`);
      setServerProblems(check.problems);
      setCreatorTerms(false);
      setUseTerms(false);
      setPublishCheck(check);
      setDiagnosticsVisible(true);
      setBottomTab('problems');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Validation failed.');
    }
  }, [moduleId]);
  const preparePublish = useCallback(async () => {
    if (projectRef.current?.module.status === 'PENDING_REVIEW') return;
    if (!(await saveAll())) return;
    try {
      if (isModuleUpdate) {
        const result = await api<{ versions: Array<{ version: string }> }>(
          `/api/dashboard/modules/ide/${moduleId}/versions`,
        );
        const currentVersion = String(result.versions[0]?.version || projectRef.current?.module.version || '1.0.0');
        setUpdateVersionPrompt({ currentVersion, value: suggestNextModuleVersion(currentVersion), error: '' });
        return;
      }
      await validateForPublish();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Validation failed.');
    }
  }, [isModuleUpdate, moduleId, saveAll, validateForPublish]);
  const confirmUpdateVersion = useCallback(async () => {
    if (!updateVersionPrompt || !projectRef.current) return;
    const nextVersion = updateVersionPrompt.value.trim();
    if (!MODULE_VERSION_PATTERN.test(nextVersion)) {
      setUpdateVersionPrompt((current) =>
        current ? { ...current, error: 'Use three numeric parts, such as 1.0.1 or 1.0.01.' } : current,
      );
      return;
    }
    if (!isModuleVersionGreater(nextVersion, updateVersionPrompt.currentVersion)) {
      setUpdateVersionPrompt((current) =>
        current ? { ...current, error: `Enter a version greater than ${current.currentVersion}.` } : current,
      );
      return;
    }
    try {
      const currentProject = projectRef.current;
      const result = await api<{ manifest: Record<string, unknown>; projectRevision: number }>(
        `/api/dashboard/modules/ide/${moduleId}/manifest`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            manifest: { ...currentProject.project.manifest, version: nextVersion },
            expectedRevision: currentProject.project.revision,
          }),
        },
      );
      setProject((current) =>
        current
          ? {
              ...current,
              module: { ...current.module, version: nextVersion },
              project: { ...current.project, manifest: result.manifest, revision: result.projectRevision },
            }
          : current,
      );
      setUpdateVersionPrompt(null);
      await validateForPublish();
    } catch (reason) {
      setUpdateVersionPrompt((current) =>
        current ? { ...current, error: reason instanceof Error ? reason.message : 'Version failed to save.' } : current,
      );
    }
  }, [moduleId, setProject, updateVersionPrompt, validateForPublish]);
  const publish = useCallback(async () => {
    setPublishing(true);
    try {
      const result = await api<{ version: string; packageHash: string }>(
        `/api/dashboard/modules/ide/${moduleId}/publish`,
        { method: 'POST', body: JSON.stringify({ creatorTerms, useTerms }) },
      );
      log(`Submitted version ${result.version} (${result.packageHash.slice(0, 12)}…).`, 'output', 'success');
      setPublishCheck(null);
      await Promise.all([loadProject(moduleId, false), loadModules()]);
    } catch (reason) {
      if (reason instanceof ApiError && Array.isArray(reason.payload.problems))
        setServerProblems(reason.payload.problems as ProjectProblem[]);
      setError(reason instanceof Error ? reason.message : 'Publish failed.');
    } finally {
      setPublishing(false);
    }
  }, [loadModules, loadProject, log, moduleId, creatorTerms, useTerms]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (!projectRef.current || document.querySelector('[data-slot="dialog-content"]')) return;
      if (!(event.ctrlKey || event.metaKey)) return;
      if (event.shiftKey && event.key === 'Enter') {
        event.preventDefault();
        setTool(shortcut);
        return;
      }
      if (event.key.toLowerCase() === 'p') {
        event.preventDefault();
        setQuickMode(event.shiftKey ? 'commands' : 'files');
        setQuickQuery('');
      }
      if (event.key.toLowerCase() === 's') {
        event.preventDefault();
        if (activeFile) void saveProjectFile(activeFile.id);
        else if (studioScript) void saveStudioScript();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [activeFile, saveProjectFile, saveStudioScript, studioScript, shortcut]);

  const beginResize = (kind: 'left' | 'bottom', event: ReactPointerEvent) => {
    event.preventDefault();
    const startX = event.clientX;
    const startY = event.clientY;
    const initial = kind === 'left' ? leftWidth : bottomHeight;
    const move = (pointer: PointerEvent) => {
      if (kind === 'left') setLeftWidth(Math.min(440, Math.max(210, initial + pointer.clientX - startX)));
      else setBottomHeight(Math.min(380, Math.max(110, initial - pointer.clientY + startY)));
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };

  const allProblems = useMemo(
    () => [...Object.values(diagnostics).flat(), ...serverProblems],
    [diagnostics, serverProblems],
  );
  const saveLabel =
    activeDraft?.status === 'saving'
      ? 'Saving…'
      : activeDraft?.status === 'failed'
        ? 'Save failed'
        : activeDraft?.status === 'conflict'
          ? 'Conflict'
          : hasDirty
            ? 'Unsaved'
            : 'Saved';
  const quickFiles =
    project?.files
      .filter((file) => file.kind !== 'folder' && file.path.toLowerCase().includes(quickQuery.toLowerCase()))
      .slice(0, 20) || [];
  function toggleSplit() {
    const other = scripts.find((f) => f.id !== activeProjectId);
    if (second) {
      setSplitId('');
      return;
    }
    if (!activeScript || !other) {
      setError('Open a project script and create a second script to split the editor.');
      return;
    }
    setSplitId(other.id);
  }
  function exportProject() {
    if (!project) return;
    const a = document.createElement('a');
    const files = project.files.map((file) => ({ ...file, sourceCode: drafts[file.id]?.value ?? file.sourceCode }));
    a.href = URL.createObjectURL(
      new Blob([JSON.stringify({ manifest: project.project.manifest, files }, null, 2)], { type: 'application/json' }),
    );
    a.download = 'module-' + project.module.id + '.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  const commands = [
    ...toolNames.map((name) => ({ label: name, run: () => setTool(name) })),
    { label: 'View permissions', run: () => setTool('Inspector') },
    { label: 'Go to definition', run: () => setTool('Inspector') },
    { label: 'Compare versions', run: () => setTool('Version history') },
    { label: 'Validate module', run: () => setTool('Publish readiness') },
    { label: 'Toggle focus mode', run: focus },
    { label: 'Toggle split editor', run: toggleSplit },
    { label: 'Export module', run: exportProject },
    { label: 'Create shared module', run: () => setNewItem({ kind: 'shared_module', name: '' }) },
    ...(activeScript
      ? [
          {
            label: 'Generate player joined handler',
            run: () => applyScripts([{ ...activeScript, source: eventSnippet + '\n' + activeScript.source }]),
          },
        ]
      : []),
    ...(studioScript ? [{ label: 'Save to Studio', run: () => void saveStudioScript() }] : []),
    { label: 'Save all files', run: () => void saveAll() },
    { label: isModuleUpdate ? 'Update module' : 'Publish module', run: () => void preparePublish() },
    { label: 'Edit module info', run: openModuleInfo },
    { label: 'Create server script', run: () => setNewItem({ kind: 'server_script', name: '' }) },
    { label: 'Create client script', run: () => setNewItem({ kind: 'client_script', name: '' }) },
    {
      label: 'Connect Roblox Studio',
      run: () =>
        void api<{ code: string; expiresAt: string }>(`/api/dashboard/modules/ide/${moduleId}/studio/pair`, {
          method: 'POST',
        })
          .then(setPairing)
          .catch((reason) => setError(reason.message)),
    },
  ].filter((command) => command.label.toLowerCase().includes(quickQuery.toLowerCase()));
  async function createProject(file?: File) {
    if (creating || !title.trim()) return;
    setCreating(true);
    try {
      if (file && (!/\.(lua|luau|txt)$/i.test(file.name) || file.size > 1_000_000))
        throw new Error('Choose a .lua, .luau or .txt module up to 250,000 characters.');
      const sourceCode = await file?.text();
      const result = await api<{ module: ModuleSummary }>('/api/dashboard/modules/ide', {
        method: 'POST',
        body: JSON.stringify({ name: title.trim(), sourceCode }),
      });
      setModules((current) => [result.module, ...current]);
      setModuleId(result.module.id);
      window.history.replaceState({}, '', '?module=' + encodeURIComponent(result.module.id));
      setNewProject(false);
      setError('');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Creation failed.');
    } finally {
      setCreating(false);
    }
  }
  const pair = () =>
    api<{ code: string; expiresAt: string }>(`/api/dashboard/modules/ide/${moduleId}/studio/pair`, { method: 'POST' })
      .then(setPairing)
      .catch((reason) => setError(reason.message));
  const mutable = (file: ProjectFile) => !['Server', 'Client', 'Shared', 'UI', 'module.json'].includes(file.path);
  return (
    <div
      className={`flex min-h-dvh flex-col bg-background text-foreground lg:h-dvh lg:min-h-0 ${!filesVisible && !diagnosticsVisible ? 'h-dvh' : ''}`}
    >
      <header className="flex flex-wrap items-center gap-2 border-b border-border px-3 py-2 [&_button_svg]:size-4">
        <Button type="button" asChild variant="ghost" size="icon" className="size-8" title="My modules">
          <Link href="/dashboard/creator/modules">
            <ArrowLeft className="size-4" />
            <span className="sr-only">My modules</span>
          </Link>
        </Button>
        <h1 className="flex items-center gap-1 border-l border-border pl-2 text-sm font-semibold">
          <PageIcon name="modules" compact />
          <span className="max-sm:sr-only">Module IDE</span>
        </h1>
        {project && (
          <>
            <Input
              aria-label="Module name"
              className="h-8 w-32 max-sm:flex-1 border-transparent bg-muted font-medium shadow-none sm:w-44"
              value={moduleName}
              maxLength={120}
              onChange={(event) => {
                moduleNameRef.current = event.target.value;
                setModuleNameState(event.target.value);
                setModuleNameStatus(event.target.value.trim() === project.module.name ? 'saved' : 'dirty');
              }}
              onBlur={() => void saveModuleName()}
            />
            {moduleNameStatus !== 'saved' && (
              <Status variant={moduleNameStatus === 'failed' ? 'error' : 'default'}>Title {moduleNameStatus}</Status>
            )}
            <Button
              type="button"
              size="icon"
              className="size-8"
              variant="ghost"
              title="Module info"
              aria-label="Module info"
              onClick={openModuleInfo}
            >
              <Settings2 />
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              aria-label="Commands"
              className="ml-auto hidden w-52 justify-between xl:flex"
              onClick={() => {
                setQuickQuery('');
                setQuickMode('commands');
              }}
            >
              <Terminal /> Commands <kbd className="text-muted-foreground">Ctrl/⌘ ⇧ P</kbd>
            </Button>
            <div className="ml-auto flex flex-wrap items-center gap-2 max-sm:order-last max-sm:w-full max-sm:justify-between max-sm:gap-1 max-sm:[&_button]:px-2">
              <Button type="button" size="sm" variant="outline" onClick={() => setTool('Run module tests')}>
                <Play />
                Test
              </Button>
              {connected ? (
                <Status variant="success">
                  <span className="size-1.5 rounded-full bg-current" />
                  Studio<span className="max-sm:sr-only"> connected</span>
                </Status>
              ) : (
                <Button type="button" variant="outline" size="sm" onClick={() => void pair()}>
                  <span className="max-sm:sr-only">Connect </span>Studio
                </Button>
              )}
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={!hasDirty}
                onClick={() => {
                  void saveAll();
                  if (studioScript?.dirty) void saveStudioScript();
                }}
              >
                {saveLabel === 'Saved' ? <CircleCheck /> : <Save />}
                {saveLabel === 'Unsaved' ? 'Save all' : saveLabel}
              </Button>
              <Button
                type="button"
                size="sm"
                disabled={publishing || project.module.status === 'PENDING_REVIEW'}
                onClick={() => void preparePublish()}
              >
                <CloudUpload />
                {project.module.status === 'PENDING_REVIEW' ? 'Under review' : isModuleUpdate ? 'Update' : 'Publish'}
              </Button>
            </div>
          </>
        )}
        <div className={project ? '' : 'ml-auto'}>
          <ThemeToggle />
        </div>
      </header>
      {pairing && !connected && (
        <div className="flex flex-wrap items-center gap-3">
          <Status variant="info">Studio code {pairing.code}</Status>Expires at{' '}
          {new Date(pairing.expiresAt).toLocaleTimeString()}
          <Button type="button" variant="ghost" onClick={() => setPairing(null)}>
            Dismiss
          </Button>
        </div>
      )}
      {error && (
        <Status role="alert" variant="error" className="max-w-full whitespace-normal">
          {error}
          <Button type="button" variant="ghost" size="icon" aria-label="Dismiss error" onClick={() => setError('')}>
            <X />
          </Button>
        </Status>
      )}
      {!project ? (
        <Card className="mx-auto mt-6 w-full max-w-lg">
          <CardHeader>
            <CardTitle>{loading ? 'Loading project…' : newProject ? 'New project' : 'Open a module'}</CardTitle>
            <CardDescription>
              {newProject
                ? 'Start with a template or import a single-file module as Server/Main.server in a private draft.'
                : 'Choose a project from My modules or create a new draft.'}
            </CardDescription>
          </CardHeader>
          {!loading && (
            <CardContent>
              {newProject ? (
                <form
                  className="space-y-3"
                  onSubmit={(e) => {
                    e.preventDefault();
                    const file = new FormData(e.currentTarget).get('moduleFile');
                    void createProject(file instanceof File && file.name ? file : undefined);
                  }}
                >
                  <label>
                    Module name
                    <Input required maxLength={120} value={title} onChange={(e) => setTitle(e.target.value)} />
                  </label>
                  <label className="block">
                    Legacy module (optional)
                    <Input type="file" name="moduleFile" accept=".lua,.luau,.txt" disabled={creating}
                      onChange={(event) => {
                        const file = event.target.files?.[0];
                        if (file && !title.trim()) setTitle(file.name.replace(/\.(lua|luau|txt)$/i, '').slice(0, 120));
                      }}
                    />
                  </label>
                  <Button type="submit" disabled={creating || !title.trim()}>
                    Create draft
                  </Button>
                </form>
              ) : (
                <Button type="button" onClick={() => setNewProject(true)}>
                  New project
                </Button>
              )}
            </CardContent>
          )}
        </Card>
      ) : (
        <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
          <nav
            aria-label="Editor tools"
            className="flex shrink-0 gap-1 overflow-auto border-b border-border bg-muted/50 p-1 lg:flex-col lg:border-b-0 lg:border-r lg:py-3"
          >
            {(
              [
                ['Find in project', Search],
                ['Configuration', SlidersHorizontal],
                ['Version history', History],
                ['API reference', BookOpen],
                ['Inspector', FileSearch],
                ['Publish readiness', ListChecks],
              ] as const
            ).map(([name, Icon]) => (
              <Button
                key={name}
                type="button"
                variant="ghost"
                size="icon"
                className="size-9 shrink-0 text-muted-foreground hover:text-foreground"
                aria-label={name}
                title={name}
                onClick={() => setTool(name)}
              >
                <Icon className="size-[17px]" />
              </Button>
            ))}
            <Button
              type="button"
              size="icon"
              variant="ghost"
              title="Toggle focus mode"
              aria-label="Toggle focus mode"
              aria-pressed={!filesVisible && !diagnosticsVisible}
              className="size-9 shrink-0 lg:mt-auto"
              onClick={focus}
            >
              <Scan className="size-4" />
            </Button>
          </nav>
          <main
            className="grid min-h-0 min-w-0 flex-1"
            style={{
              gridTemplateColumns:
                compactLayout || !filesVisible ? 'minmax(0,1fr)' : `${leftWidth}px 3px minmax(0,1fr)`,
            }}
          >
            <Card
              id="project-files"
              className={
                filesVisible
                  ? 'flex min-h-0 flex-col overflow-hidden rounded-none border-0 border-b bg-muted/40 shadow-none lg:border-0'
                  : 'hidden'
              }
            >
              <CardHeader className="gap-3 p-3">
                <CardTitle className="flex items-center justify-between text-sm">
                  Project files
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => setNewItem({ kind: 'server_script', name: '' })}
                  >
                    <Plus />
                    New
                  </Button>
                </CardTitle>
                <div className="relative">
                  <Search className="absolute left-2.5 top-2 size-4 text-muted-foreground" />
                  <Input
                    className="h-8 bg-background pl-8 text-sm shadow-none"
                    aria-label="Search files"
                    placeholder="Search files"
                    value={fileSearch}
                    onChange={(e) => setFileSearch(e.target.value)}
                  />
                </div>
              </CardHeader>
              <CardContent className="max-h-60 min-h-0 flex-1 overflow-auto px-3 max-lg:flex-none lg:max-h-none">
                {connected && (
                  <div className="mb-3">
                    <Select
                      aria-label="Studio Explorer"
                      value=""
                      disabled={!!studioRequest || studioScript?.saving}
                      options={[
                        { value: '', label: studioRequest ? 'Opening script…' : 'Browse Studio', disabled: true },
                        ...studioItems.map((node) => ({
                          value: node.id,
                          label: (node.isScript ? 'Open ' : 'Load children of ') + node.path,
                        })),
                      ]}
                      onValueChange={(id) => void openStudioItem(id)}
                    />
                  </div>
                )}
                {flatFiles.map(({ file, depth }) => (
                  <div
                    key={file.id}
                    className={`group flex items-center rounded-md ${activeFile?.id === file.id ? 'bg-accent ring-1 ring-border' : ''}`}
                    style={{ paddingLeft: depth * 16 }}
                  >
                    <Button
                      type="button"
                      variant="ghost"
                      aria-current={activeFile?.id === file.id ? 'page' : undefined}
                      className="h-9 min-w-0 flex-1 justify-start px-2 text-[13px]"
                      aria-expanded={file.kind === 'folder' ? expanded.has(file.path) : undefined}
                      onContextMenu={(e) => {
                        e.preventDefault();
                        setActions(file);
                      }}
                      onClick={() => {
                        setSelectedFileId(file.id);
                        openProjectFile(file);
                      }}
                      draggable={mutable(file)}
                      onDragStart={(e) => e.dataTransfer.setData('text/rolink-file', file.id)}
                      onDragOver={(e) => {
                        if (file.kind === 'folder') e.preventDefault();
                      }}
                      onDrop={(e) => {
                        e.preventDefault();
                        const moving = project.files.find((f) => f.id === e.dataTransfer.getData('text/rolink-file'));
                        if (moving && file.kind === 'folder' && moving.id !== file.id)
                          void performFileAction({
                            action: 'move',
                            id: moving.id,
                            path: file.path + '/' + moving.name,
                          });
                      }}
                    >
                      {fileIcon(file, expanded.has(file.path))}
                      <span className="truncate">
                        {file.name}
                        {drafts[file.id]?.dirty ? ' *' : ''}
                      </span>
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="size-8 text-muted-foreground [@media(hover:hover)]:opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 [&_svg]:size-4"
                      aria-label={'Actions for ' + file.name}
                      onClick={() => setActions(file)}
                    >
                      <Ellipsis />
                    </Button>
                  </div>
                ))}
                {!flatFiles.length && <p className="text-sm text-muted-foreground">No matching files.</p>}
              </CardContent>
              <CardDescription className="border-t border-border px-4 py-3 text-xs">
                Revision {project.project.revision}
                {project.project.requiredRuntimeVersion && ` · Runtime ${project.project.requiredRuntimeVersion}`}
              </CardDescription>
            </Card>
            {!compactLayout && filesVisible && (
              <div
                onPointerDown={(e) => beginResize('left', e)}
                className="cursor-col-resize touch-none bg-border hover:bg-ring"
              />
            )}
            <section
              className="grid min-h-0 min-w-0"
              style={{
                gridTemplateRows: compactLayout
                  ? `${filesVisible || diagnosticsVisible ? '65dvh' : 'minmax(0,1fr)'} ${diagnosticsVisible ? '15rem' : 'auto'}`
                  : diagnosticsVisible
                    ? `minmax(0,1fr) 3px min(${bottomHeight}px,35%)`
                    : 'minmax(0,1fr) auto',
              }}
            >
              <Card className="flex min-h-0 flex-col overflow-hidden rounded-none border-0 shadow-none">
                <CardHeader className="gap-0 p-0">
                  <CardTitle className="sr-only">Editor</CardTitle>
                  <div className="flex items-center border-b border-border bg-muted/60 [&_svg]:size-4">
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      className="mx-1 size-8 shrink-0"
                      aria-controls="project-files"
                      aria-expanded={filesVisible}
                      aria-label="Project files"
                      title="Toggle project files"
                      onClick={() => setFilesVisible(!filesVisible)}
                    >
                      <PanelLeft />
                    </Button>
                    <div className="flex min-w-0 flex-1 overflow-x-auto">
                      {tabs.map((key) => {
                        const file = project.files.find((item) => 'project:' + item.id === key);
                        const name = file?.name || studioScript?.path || 'Studio';
                        return (
                          <div
                            key={key}
                            className={`flex shrink-0 items-center border-r border-border border-t-2 pr-1 ${activeTab === key ? 'border-t-primary bg-card' : 'border-t-transparent text-muted-foreground'}`}
                          >
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              className="h-10 rounded-none pr-2"
                              aria-pressed={activeTab === key}
                              onClick={() => setActiveTab(key)}
                            >
                              {file && fileIcon(file, false)}
                              {name}
                              {file && drafts[file.id]?.dirty ? ' *' : ''}
                            </Button>
                            <Button
                              type="button"
                              size="icon"
                              variant="ghost"
                              className="size-7 text-muted-foreground"
                              aria-label={'Close ' + name}
                              onClick={() => void closeTab(key)}
                            >
                              <X />
                            </Button>
                          </div>
                        );
                      })}
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="size-9 shrink-0"
                      title="Split editor"
                      aria-label="Split editor"
                      aria-pressed={!!second}
                      disabled={!activeScript || scripts.length < 2}
                      onClick={toggleSplit}
                    >
                      <Columns2 />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="size-9 shrink-0 xl:hidden"
                      aria-label="Commands"
                      onClick={() => {
                        setQuickQuery('');
                        setQuickMode('commands');
                      }}
                    >
                      <Terminal />
                    </Button>
                  </div>
                  <CardDescription className="flex items-center justify-between gap-2 border-b border-border px-4 py-2 text-xs">
                    <span className="truncate">
                      {activeFile?.path || studioScript?.path || 'Open a file to start editing.'}
                    </span>
                    {activeTab && (
                      <span>
                        {activeFile?.kind === 'manifest' ? 'JSON' : activeFile?.kind === 'ui' ? 'UI' : 'Luau'}
                      </span>
                    )}
                  </CardDescription>
                </CardHeader>
                <CardContent className="min-h-0 flex-1 overflow-auto p-0">
                  {activeFile && activeDraft ? (
                    <div className={second ? 'grid h-full grid-rows-2 lg:grid-cols-2 lg:grid-rows-1' : 'h-full'}>
                      <div className="min-h-0 min-w-0">
                        <ModuleIdeEditor
                          contrast={contrast}
                          key={activeFile.id}
                          jump={jump}
                          value={activeDraft.value}
                          path={activeFile.path}
                          language={activeFile.kind === 'manifest' ? 'json' : 'luau'}
                          projectPaths={project?.files.map((file) => file.path) || []}
                          onChange={(value) =>
                            setDrafts((current) => ({
                              ...current,
                              [activeFile.id]: {
                                ...current[activeFile.id],
                                value,
                                dirty: value !== activeFile.sourceCode,
                                status: value !== activeFile.sourceCode ? 'dirty' : 'saved',
                              },
                            }))
                          }
                          onSave={() => void saveProjectFile(activeFile.id)}
                          onDiagnostics={(items) =>
                            setDiagnostics((current) => ({ ...current, [activeFile.path]: items }))
                          }
                        />
                      </div>
                      {second && (
                        <div className="flex min-h-0 min-w-0 flex-col border-l border-border">
                          <div className="flex items-center gap-2 border-b border-border p-1">
                            <Select
                              aria-label="Second script"
                              value={second.id}
                              onValueChange={setSplitId}
                              options={scripts
                                .filter((f) => f.id !== activeProjectId)
                                .map((f) => ({ label: f.path, value: f.id }))}
                            />
                            <Button
                              type="button"
                              size="icon"
                              variant="ghost"
                              aria-label="Close split"
                              onClick={() => setSplitId('')}
                            >
                              <X className="size-4" />
                            </Button>
                          </div>
                          <div className="min-h-0 flex-1">
                            <ModuleIdeEditor
                              contrast={contrast}
                              key={second.id}
                              secondary
                              value={second.source}
                              path={second.path}
                              projectPaths={project.files.map((f) => f.path)}
                              onChange={(value) =>
                                setDrafts((old) => ({
                                  ...old,
                                  [second.id]: { ...old[second.id], value, dirty: true, status: 'dirty' },
                                }))
                              }
                              onSave={() => void saveProjectFile(second.id)}
                              onDiagnostics={(items) => setDiagnostics((old) => ({ ...old, [second.path]: items }))}
                            />
                          </div>
                        </div>
                      )}
                    </div>
                  ) : activeFile?.kind === 'ui' ? (
                    <>
                      <UiTree value={activeFile.uiTree} />
                      <pre className="text-xs">{JSON.stringify(activeFile.uiTree, null, 2)}</pre>
                    </>
                  ) : activeTab.startsWith('studio:') && studioScript ? (
                    <div className="flex h-full flex-col">
                      <Button
                        type="button"
                        variant="outline"
                        disabled={!studioScript.dirty || studioScript.saving}
                        onClick={() => void saveStudioScript()}
                      >
                        Save to Studio
                      </Button>
                      <div className="min-h-0 flex-1">
                        <ModuleIdeEditor
                          contrast={contrast}
                          value={studioScript.source}
                          path={`Studio/${studioScript.path}`}
                          projectPaths={project?.files.map((file) => file.path) || []}
                          onChange={(value) =>
                            setStudioScript((current) =>
                              current ? { ...current, source: value, dirty: true } : current,
                            )
                          }
                          onSave={() => void saveStudioScript()}
                          onDiagnostics={(items) =>
                            setDiagnostics((current) => ({ ...current, [`Studio/${studioScript.path}`]: items }))
                          }
                        />
                      </div>
                    </div>
                  ) : (
                    <p className="p-4 text-sm text-muted-foreground">
                      Select a script or press Ctrl/⌘ + P to find a file.
                    </p>
                  )}
                </CardContent>
              </Card>
              {!compactLayout && diagnosticsVisible && (
                <div
                  onPointerDown={(e) => beginResize('bottom', e)}
                  className="cursor-row-resize touch-none bg-border hover:bg-ring"
                />
              )}
              <Card className="flex min-h-0 flex-col overflow-hidden rounded-none border-0 border-t shadow-none">
                <CardHeader className="bg-muted/40 px-2 py-1">
                  <CardTitle className="sr-only">Diagnostics</CardTitle>
                  <div className="flex flex-wrap items-center gap-1">
                    {(['problems', 'output', 'studio'] as const).map((tab) => (
                      <Button
                        key={tab}
                        type="button"
                        size="sm"
                        variant="ghost"
                        className={
                          tab === bottomTab ? 'text-foreground underline underline-offset-8' : 'text-muted-foreground'
                        }
                        aria-pressed={tab === bottomTab}
                        onClick={() => {
                          setBottomTab(tab);
                          setDiagnosticsVisible(true);
                        }}
                      >
                        {tab === 'problems'
                          ? 'Problems (' + allProblems.length + ')'
                          : tab === 'output'
                            ? 'Output'
                            : 'Studio sync'}
                      </Button>
                    ))}
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      className="ml-auto size-8"
                      aria-expanded={diagnosticsVisible}
                      aria-controls="diagnostic-content"
                      aria-label="Diagnostics"
                      onClick={() => setDiagnosticsVisible(!diagnosticsVisible)}
                    >
                      {diagnosticsVisible ? <ChevronDown className="size-4" /> : <ChevronUp className="size-4" />}
                    </Button>
                  </div>
                </CardHeader>
                <CardContent
                  id="diagnostic-content"
                  hidden={!diagnosticsVisible}
                  className="space-y-1 overflow-auto p-4 text-sm text-muted-foreground"
                >
                  {bottomTab === 'problems' ? (
                    allProblems.length ? (
                      allProblems.map((problem, index) => (
                        <Button
                          key={index}
                          type="button"
                          variant="ghost"
                          className="h-auto w-full justify-start whitespace-normal break-all py-2 text-left"
                          onClick={() => {
                            const file = project.files.find((item) => item.path === problem.file);
                            if (file) openProjectFile(file);
                          }}
                        >
                          <Status variant={problem.severity === 'error' ? 'error' : 'warning'}>
                            {problem.severity}
                          </Status>
                          {problem.file} {problem.line} {problem.message}
                        </Button>
                      ))
                    ) : (
                      <p className="flex items-center gap-2">
                        <CircleCheck className="size-4" />
                        No problems detected in open files.
                      </p>
                    )
                  ) : logs.some((item) => item.channel === bottomTab) ? (
                    logs
                      .filter((item) => item.channel === bottomTab)
                      .map((item) => (
                        <p key={item.id} className="break-all">
                          {item.time} {item.message}
                        </p>
                      ))
                  ) : (
                    'No events yet.'
                  )}
                </CardContent>
              </Card>
            </section>
          </main>
          {tool && (
            <ModuleTools
              key={moduleId}
              tool={tool}
              contrast={contrast}
              shortcut={shortcut}
              setContrast={(value) => {
                setContrast(value);
                localStorage.setItem('rolink-ide-contrast', String(value));
              }}
              setShortcut={(value) => {
                setShortcut(value);
                localStorage.setItem('rolink-ide-shortcut', value);
              }}
              covers={project.module.coverImages?.length || 0}
              issues={Object.values(diagnostics)
                .flat()
                .filter((item) => item.severity === 'error' && scripts.some((f) => f.path === item.file))}
              select={setTool}
              moduleId={moduleId}
              name={moduleName}
              version={project.module.version}
              description={project.module.description}
              manifest={project.project.manifest}
              entry={entry}
              files={scripts}
              active={activeScript}
              open={openScript}
              apply={applyScripts}
              checkpoint={checkpoint}
              checkpoints={checkpoints}
              validate={async () => {
                if (!(await saveAll())) throw Error('Save failed. Check the editor for conflicts.');
                const report = await api<PublishCheck>(`/api/dashboard/modules/ide/${moduleId}/validate`);
                setServerProblems(report.problems);
                return report;
              }}
            />
          )}
        </div>
      )}
      {actions && (
        <Dialog open onOpenChange={() => setActions(null)}>
          <DialogContent className="space-y-4">
            <DialogHeader>
              <DialogTitle className="break-all">{actions.name}</DialogTitle>
              <DialogDescription className="break-all">{actions.path}</DialogDescription>
            </DialogHeader>
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                onClick={() => {
                  openProjectFile(actions);
                  setActions(null);
                }}
              >
                Open
              </Button>
              {actions.kind === 'folder' && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setSelectedFileId(actions.id);
                    setNewItem({ kind: 'shared_module', name: '' });
                    setActions(null);
                  }}
                >
                  New child
                </Button>
              )}
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  void navigator.clipboard.writeText(actions.path);
                  setActions(null);
                }}
              >
                Copy path
              </Button>
              {mutable(actions) && (
                <>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => {
                      setActions(null);
                      void renameFile(actions);
                    }}
                  >
                    Rename
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => {
                      setActions(null);
                      void duplicateFile(actions);
                    }}
                  >
                    Duplicate
                  </Button>
                  <Button
                    type="button"
                    variant="destructive"
                    onClick={() => {
                      setActions(null);
                      void deleteFile(actions);
                    }}
                  >
                    Delete
                  </Button>
                </>
              )}
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setActions(null)}>
                Cancel
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
      {newItem && (
        <Dialog open onOpenChange={() => setNewItem(null)}>
          <DialogContent>
            <form
              className="space-y-4"
              onSubmit={(e) => {
                e.preventDefault();
                void createItem();
              }}
            >
              <DialogHeader>
                <DialogTitle>New project file</DialogTitle>
                <DialogDescription>Choose a type and name for the new item.</DialogDescription>
              </DialogHeader>
              <Select
                aria-label="File type"
                options={Object.entries({
                  folder: 'Folder',
                  server_script: 'Server script',
                  client_script: 'Client script',
                  shared_module: 'Shared module',
                }).map(([value, label]) => ({ value, label }))}
                value={newItem.kind}
                onValueChange={(value) => setNewItem({ ...newItem, kind: value as ModuleFileKind })}
              />
              <label>
                File name
                <Input
                  required
                  value={newItem.name}
                  onChange={(e) => setNewItem({ ...newItem, name: e.target.value })}
                />
              </label>
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setNewItem(null)}>
                  Cancel
                </Button>
                <Button type="submit">Add</Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      )}
      {quickMode && (
        <Dialog open onOpenChange={() => setQuickMode(null)}>
          <DialogContent className="max-h-[85dvh] space-y-3 overflow-y-auto">
            <DialogTitle>{quickMode === 'files' ? 'Go to file' : 'Run a command'}</DialogTitle>
            <Input aria-label="Search project" value={quickQuery} onChange={(e) => setQuickQuery(e.target.value)} />
            {quickMode === 'files'
              ? quickFiles.map((file) => (
                  <Button
                    type="button"
                    className="w-full justify-start"
                    variant="ghost"
                    key={file.id}
                    onClick={() => {
                      openProjectFile(file);
                      setQuickMode(null);
                    }}
                  >
                    {fileIcon(file)}
                    <span className="truncate">{file.path}</span>
                  </Button>
                ))
              : commands.map((command) => (
                  <Button
                    type="button"
                    className="w-full justify-start"
                    variant="ghost"
                    key={command.label}
                    onClick={() => {
                      command.run();
                      setQuickMode(null);
                    }}
                  >
                    {command.label}
                  </Button>
                ))}
            <Button type="button" variant="outline" onClick={() => setQuickMode(null)}>
              Cancel
            </Button>
          </DialogContent>
        </Dialog>
      )}
      {conflict && (
        <Dialog open onOpenChange={() => setConflict(null)}>
          <DialogContent className="max-h-[85dvh] max-w-4xl space-y-4 overflow-auto">
            <DialogHeader>
              <DialogTitle>Revision conflict · {conflict.title}</DialogTitle>
              <DialogDescription>Compare the two copies before choosing a version.</DialogDescription>
            </DialogHeader>
            <div className="grid gap-3 sm:grid-cols-2">
              {[conflict.browserSource, conflict.serverSource].map((source, i) => (
                <div key={i} className="min-w-0">
                  {i === 0 ? 'Browser' : conflict.kind === 'studio' ? 'Studio' : 'Server'}
                  <pre className="max-h-72 overflow-auto bg-muted p-3 text-xs">{source}</pre>
                </div>
              ))}
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  if (conflict.kind === 'project' && conflict.fileId) {
                    const id = conflict.fileId;
                    setDrafts((current) => ({
                      ...current,
                      [id]: {
                        value: conflict.serverSource,
                        revision: Number(conflict.serverRevision),
                        dirty: false,
                        status: 'saved',
                      },
                    }));
                    setProject((current) =>
                      current
                        ? {
                            ...current,
                            files: current.files.map((file) =>
                              file.id === id
                                ? {
                                    ...file,
                                    sourceCode: conflict.serverSource,
                                    revision: Number(conflict.serverRevision),
                                  }
                                : file,
                            ),
                          }
                        : current,
                    );
                  } else
                    setStudioScript((current) =>
                      current
                        ? {
                            ...current,
                            source: conflict.serverSource,
                            revision: String(conflict.serverRevision),
                            dirty: false,
                          }
                        : current,
                    );
                  setConflict(null);
                }}
              >
                Use {conflict.kind === 'studio' ? 'Studio' : 'server'} version
              </Button>
              <Button
                type="button"
                onClick={() => {
                  if (conflict.kind === 'project' && conflict.fileId) {
                    const id = conflict.fileId;
                    setDrafts((current) => ({
                      ...current,
                      [id]: { ...current[id], revision: Number(conflict.serverRevision), dirty: true, status: 'dirty' },
                    }));
                  } else {
                    setStudioScript((current) =>
                      current ? { ...current, revision: String(conflict.serverRevision), dirty: true } : current,
                    );
                    window.setTimeout(() => void saveStudioScript(String(conflict.serverRevision)), 0);
                  }
                  setConflict(null);
                }}
              >
                Keep browser version
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
      {updateVersionPrompt && (
        <Dialog open onOpenChange={() => setUpdateVersionPrompt(null)}>
          <DialogContent>
            <form
              className="space-y-4"
              onSubmit={(e) => {
                e.preventDefault();
                void confirmUpdateVersion();
              }}
            >
              <DialogHeader>
                <DialogTitle>Update version</DialogTitle>
                <DialogDescription>
                  Choose a version higher than {updateVersionPrompt.currentVersion}.
                </DialogDescription>
              </DialogHeader>
              <label>
                New version
                <Input
                  required
                  value={updateVersionPrompt.value}
                  onChange={(e) => setUpdateVersionPrompt({ ...updateVersionPrompt, value: e.target.value, error: '' })}
                />
              </label>
              {updateVersionPrompt.error && (
                <p role="alert" className="text-destructive">
                  {updateVersionPrompt.error}
                </p>
              )}
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setUpdateVersionPrompt(null)}>
                  Cancel
                </Button>
                <Button type="submit">Continue</Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      )}
      {publishCheck && (
        <Dialog open onOpenChange={() => setPublishCheck(null)}>
          <DialogContent className="max-h-[85dvh] space-y-4 overflow-auto">
            <DialogHeader>
              <DialogTitle>{publishCheck.ready ? 'Ready for review' : 'Resolve errors before submitting'}</DialogTitle>
              <DialogDescription>
                {publishCheck.summary.scripts} scripts checked · {publishCheck.summary.uiRoots} UI roots bundled
              </DialogDescription>
            </DialogHeader>
            <div className="flex gap-2">
              <Status variant={publishCheck.summary.errors ? 'error' : 'success'}>
                {publishCheck.summary.errors} errors
              </Status>
              <Status variant={publishCheck.summary.warnings ? 'warning' : 'default'}>
                {publishCheck.summary.warnings} warnings
              </Status>
            </div>
            {publishCheck.problems.map((problem, i) => (
              <p key={i} className="break-words text-sm">
                {problem.file} {problem.message}
              </p>
            ))}
            {publishCheck.ready && (
              <>
                <div className="flex items-center gap-2">
                  <Checkbox
                    id="creator-terms"
                    checked={creatorTerms}
                    onCheckedChange={(value) => setCreatorTerms(value === true)}
                  />
                  <label htmlFor="creator-terms">
                    I agree to the{' '}
                    <Link className="underline" target="_blank" href="/terms/modules/create">
                      module creator terms
                    </Link>
                    .
                  </label>
                </div>
                <div className="flex items-center gap-2">
                  <Checkbox
                    id="use-terms"
                    checked={useTerms}
                    onCheckedChange={(value) => setUseTerms(value === true)}
                  />
                  <label htmlFor="use-terms">
                    I understand the{' '}
                    <Link className="underline" target="_blank" href="/terms/modules/use">
                      module use and UGC terms
                    </Link>
                    .
                  </label>
                </div>
              </>
            )}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setPublishCheck(null)}>
                Cancel
              </Button>
              <Button
                type="button"
                disabled={!publishCheck.ready || publishing || !creatorTerms || !useTerms}
                onClick={() => void publish()}
              >
                Submit v{String(project?.project.manifest.version || project?.module.version)} for review
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
      {moduleInfoOpen && (
        <Dialog
          open
          onOpenChange={() => {
            if (!moduleInfoSaving && !uploading) setModuleInfoOpen(false);
          }}
        >
          <DialogContent className="max-h-[90dvh] max-w-2xl overflow-auto">
            <form
              className="space-y-4"
              onSubmit={(e) => {
                e.preventDefault();
                void saveModuleInfo();
              }}
            >
              <DialogHeader>
                <DialogTitle>Module info</DialogTitle>
                <DialogDescription>Edit the marketplace listing for this project.</DialogDescription>
              </DialogHeader>
              <label className="block">
                Title
                <Input
                  required
                  maxLength={120}
                  value={moduleInfo.title}
                  onChange={(e) => setModuleInfo({ ...moduleInfo, title: e.target.value })}
                />
              </label>
              <Select
                aria-label="Category"
                options={moduleCategoryOptions([moduleInfo.category])}
                value={moduleInfo.category}
                onValueChange={(category) => setModuleInfo({ ...moduleInfo, category })}
              />
              <label className="block">
                Description
                <Textarea
                  maxLength={2000}
                  value={moduleInfo.description}
                  onChange={(e) => setModuleInfo({ ...moduleInfo, description: e.target.value })}
                />
              </label>
              <ModuleCoverEditor
                value={covers}
                onChange={setCovers}
                onBusyChange={setUploading}
                disabled={moduleInfoSaving}
              />
              <label className="flex items-center gap-3">
                <Switch
                  disabled={!canChangeMarketplaceVisibility || moduleInfoSaving}
                  checked={moduleVisibility === 'PUBLISHED'}
                  onCheckedChange={(checked) => setModuleVisibility(checked ? 'PUBLISHED' : 'PRIVATE')}
                />
                Show approved version in marketplace
              </label>
              {project?.module.status === 'PUBLISHED' && moduleVisibility === 'PRIVATE' && (
                <p role="alert" className="text-destructive">
                  Making this module private removes all server installations.
                </p>
              )}
              {moduleInfoError && (
                <p role="alert" className="text-destructive">
                  {moduleInfoError}
                </p>
              )}
              <DialogFooter>
                <Button
                  type="button"
                  variant="destructive"
                  disabled={uploading || moduleInfoSaving}
                  onClick={() => {
                    setModuleDeleteError('');
                    setModuleDeleteConfirmOpen(true);
                  }}
                >
                  <Trash2 />
                  Delete module
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  disabled={uploading || moduleInfoSaving}
                  onClick={() => setModuleInfoOpen(false)}
                >
                  Cancel
                </Button>
                <Button type="submit" disabled={uploading || moduleInfoSaving}>
                  Save changes
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      )}
      {moduleDeleteConfirmOpen && (
        <Dialog
          open
          onOpenChange={() => {
            if (!moduleDeleting) setModuleDeleteConfirmOpen(false);
          }}
        >
          <DialogContent role="alertdialog" className="space-y-4">
            <DialogHeader>
              <DialogTitle>Delete {project?.module.name}?</DialogTitle>
              <DialogDescription>
                This removes all project files, versions and installations. This cannot be undone.
              </DialogDescription>
            </DialogHeader>
            {moduleDeleteError && (
              <p role="alert" className="text-destructive">
                {moduleDeleteError}
              </p>
            )}
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                disabled={moduleDeleting}
                onClick={() => setModuleDeleteConfirmOpen(false)}
              >
                Cancel
              </Button>
              <Button type="button" variant="destructive" disabled={moduleDeleting} onClick={() => void deleteModule()}>
                Delete permanently
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}
