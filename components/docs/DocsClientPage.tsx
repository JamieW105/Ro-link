'use client';

import { Button } from "@/components/ui/button";
import { Table, TableHeader, TableRow, TableHead, TableBody, TableCell } from "@/components/ui/table";
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/card";
import { Stat, StatLabel, StatValue } from '@/components/ui/stat';
import { Dialog, DialogContent, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { ThemeToggle } from '@/components/dashboard/ThemeToggle';
import Image from 'next/image';
import { Input } from "@/components/ui/input";
import Link from 'next/link';
import { isValidElement, useEffect, useMemo, useRef, useState, type ReactNode, type SVGProps } from 'react';
import { ArrowRight, Home, Activity, AlertTriangle, BookOpen, Check, ChevronRight, Copy, ExternalLink, Globe2, KeyRound, Menu, Rocket, Search, Server, Settings, Shield, Terminal, Users, X } from 'lucide-react';

type IconComponent = (props: SVGProps<SVGSVGElement>) => ReactNode;
type DocCategory = 'Platform' | 'Operations' | 'Configuration' | 'Developer';

type TocItem = {
    id: string;
    title: string;
};

type StatItem = {
    label: string;
    value: string;
};

type DocPage = {
    id: string;
    category: DocCategory;
    eyebrow: string;
    title: string;
    summary: string;
    icon: IconComponent;
    stats: StatItem[];
    toc: TocItem[];
    content: ReactNode;
};

type SearchableElementProps = {
    children?: ReactNode;
    title?: ReactNode;
    description?: ReactNode;
    eyebrow?: ReactNode;
    label?: ReactNode;
    value?: ReactNode;
    items?: ReactNode[];
    headers?: ReactNode[];
    rows?: ReactNode[][];
};

type DocSearchEntry = {
    key: string;
    pageId: string;
    sectionId: string | null;
    title: string;
    subtitle: string;
    body: string;
    tokens: string;
};

type DocSearchResult = DocSearchEntry & {
    score: number;
};

const INSTALLER_PLUGIN_URL = 'https://create.roblox.com/store/asset/87859041511603/RoLink-installer';

const Icons = {
    Book: BookOpen,
    Rocket,
    Shield,
    Server,
    Settings,
    Key: KeyRound,
    Terminal,
    Activity,
    Users,
    Globe: Globe2,
    Search,
    ChevronRight,
    ExternalLink,
    Copy,
    Check,
    Menu,
    X,
    AlertTriangle,
} as const;

function cn(...classes: Array<string | false | null | undefined>) {
    return classes.filter(Boolean).join(' ');
}

function InlineCode({ children }: { children: ReactNode }) {
    return <code className="rounded-md border border-border bg-muted px-1.5 py-0.5 font-mono text-[0.92em] text-foreground">{children}</code>;
}

function ExternalAnchor({ href, children }: { href: string; children: ReactNode }) {
    return (
        <a href={href} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 text-sm font-medium text-foreground transition-colors hover:text-foreground">
            {children}
            <Icons.ExternalLink className="h-3.5 w-3.5" />
        </a>
    );
}

function SectionCard({
    id,
    eyebrow,
    title,
    description,
    children,
}: {
    id: string;
    eyebrow: string;
    title: string;
    description: string;
    children: ReactNode;
}) {
    return (
        <section id={id} className="scroll-mt-24 border-t border-border pt-10 first:border-t-0 first:pt-0">
            <p className="text-[11px] font-bold text-foreground">{eyebrow}</p>
            <h2 className="mt-3 text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">{title}</h2>
            <p className="mt-4 max-w-3xl text-base leading-8 text-muted-foreground">{description}</p>
            <div className="mt-7 space-y-5">{children}</div>
        </section>
    );
}

function Callout({
    title,
    tone = 'info',
    children,
}: {
    title: string;
    tone?: 'info' | 'warn' | 'success';
    children: ReactNode;
}) {
    const Icon = tone === 'warn' ? Icons.AlertTriangle : tone === 'success' ? Icons.Check : Icons.Activity;
    const color = tone === 'warn' ? 'text-amber-700 dark:text-amber-400' : tone === 'success' ? 'text-green-700 dark:text-green-400' : 'text-muted-foreground';
    return <Card>
        <CardHeader className="p-4 pb-2"><CardTitle className="flex items-center gap-2 text-sm"><Icon className={cn('size-4', color)} aria-hidden="true" />{title}</CardTitle></CardHeader>
        <CardContent className="px-4 pb-4 text-sm leading-7 text-muted-foreground">{children}</CardContent>
    </Card>;
}

function CodeBlock({ children, label }: { children: ReactNode; label: string }) {
    const [copied, setCopied] = useState(false);
    const codeId = `code-${label.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;

    function copyToClipboard() {
        const text = document.getElementById(codeId)?.innerText || String(children);
        navigator.clipboard.writeText(text);
        setCopied(true);
        window.setTimeout(() => setCopied(false), 1600);
    }

    return <Card className="min-w-0 overflow-hidden">
        <CardHeader className="flex flex-row items-center justify-between gap-3 border-b border-border p-3">
            <CardTitle className="truncate text-sm">{label}</CardTitle>
            <Button type="button" variant="ghost" size="sm" onClick={copyToClipboard}>{copied ? <Icons.Check className="size-4" /> : <Icons.Copy className="size-4" />}{copied ? 'Copied' : 'Copy'}</Button>
        </CardHeader>
        <pre id={codeId} className="w-full max-w-full overflow-x-auto p-4 text-sm leading-7 text-foreground"><code>{children}</code></pre>
    </Card>;
}

function Checklist({ items }: { items: string[] }) {
    return (
        <ul className="grid gap-3 md:grid-cols-2">
            {items.map((item) => (
                <li key={item} className="flex items-start gap-3 rounded-xl border border-border bg-muted px-4 py-4 text-sm leading-7 text-muted-foreground">
                    <span className="mt-1 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-border bg-muted text-foreground">
                        <Icons.Check className="h-3 w-3" />
                    </span>
                    <span>{item}</span>
                </li>
            ))}
        </ul>
    );
}

function DataTable({ headers, rows }: { headers: string[]; rows: string[][] }) {
    return <Card className="overflow-x-auto">
        <Table className="min-w-[28rem]"><TableHeader><TableRow>{headers.map(header => <TableHead key={header}>{header}</TableHead>)}</TableRow></TableHeader>
        <TableBody>{rows.map(row => <TableRow key={row.join('-')}>{row.map((cell,index) => <TableCell key={`${row[0]}-${headers[index]}`} className={index === 0 ? 'font-mono' : 'text-muted-foreground'}>{cell}</TableCell>)}</TableRow>)}</TableBody></Table>
    </Card>;
}

function InfoGrid({
    items,
    columns = 'md:grid-cols-3',
}: {
    items: Array<{ title: string; description: string; meta?: string }>;
    columns?: string;
}) {
    return <div className={cn('grid gap-4', columns)}>{items.map(item => <Card key={item.title}><CardHeader className="p-4">{item.meta && <p className="text-xs text-muted-foreground">{item.meta}</p>}<CardTitle>{item.title}</CardTitle><CardDescription className="leading-7">{item.description}</CardDescription></CardHeader></Card>)}</div>;
}

function StepList({ steps }: { steps: Array<{ title: string; description: string }> }) {
    return (
        <ol className="space-y-3">
            {steps.map((step, index) => (
                <li key={step.title} className="flex gap-4 rounded-xl border border-border bg-muted p-4">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-border bg-muted text-sm font-bold text-foreground">
                        {index + 1}
                    </span>
                    <div>
                        <h3 className="text-sm font-semibold text-foreground">{step.title}</h3>
                        <p className="mt-1 text-sm leading-7 text-muted-foreground">{step.description}</p>
                    </div>
                </li>
            ))}
        </ol>
    );
}

function ResourceCard({
    href,
    icon: Icon,
    title,
    description,
    external,
}: {
    href: string;
    icon: IconComponent;
    title: string;
    description: string;
    external?: boolean;
}) {
    const content = <Card className="h-full transition-colors hover:bg-accent/50"><CardHeader className="flex flex-row items-start gap-3 p-4"><Icon className="size-5 shrink-0 text-muted-foreground" /><div className="min-w-0 flex-1 space-y-2"><CardTitle>{title}</CardTitle><CardDescription className="leading-7">{description}</CardDescription></div><Icons.ChevronRight className="size-4 text-muted-foreground" /></CardHeader></Card>;
    return external ? <a href={href} target="_blank" rel="noreferrer" className="rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">{content}</a> : <Link href={href} className="rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">{content}</Link>;
}

function PageStat({ label, value }: StatItem) {
    return <Stat className="min-w-0 grid-cols-1 p-3"><StatLabel className="text-xs">{label}</StatLabel><StatValue className="text-sm">{value}</StatValue></Stat>;
}

function NavButton({
    active,
    icon: Icon,
    children,
    onClick,
}: {
    active: boolean;
    icon: IconComponent;
    children: ReactNode;
    onClick: () => void;
}) {
    return <Button type="button" variant="ghost" onClick={onClick} aria-current={active ? 'page' : undefined} className={cn('h-auto min-h-9 w-full justify-start px-3 py-2 text-left', active && 'bg-accent text-accent-foreground')}><Icon className="size-4 shrink-0" /><span className="truncate">{children}</span></Button>;
}

function normalizeSearchText(value: string) {
    return value.toLowerCase().replace(/\s+/g, ' ').trim();
}

function collectSearchText(node: ReactNode): string {
    if (node === null || node === undefined || typeof node === 'boolean') return '';
    if (typeof node === 'string' || typeof node === 'number') return String(node);
    if (Array.isArray(node)) return node.map(collectSearchText).filter(Boolean).join(' ');

    if (isValidElement<SearchableElementProps>(node)) {
        const props = node.props;
        const values: ReactNode[] = [props.eyebrow, props.title, props.description, props.label, props.value, props.children];

        if (Array.isArray(props.items)) values.push(...props.items);
        if (Array.isArray(props.headers)) values.push(...props.headers);
        if (Array.isArray(props.rows)) values.push(...props.rows.flat());

        return values.map(collectSearchText).filter(Boolean).join(' ');
    }

    return '';
}

function buildSearchEntries(pages: DocPage[]): DocSearchEntry[] {
    return pages.flatMap((page) => {
        const pageBody = [
            page.eyebrow,
            page.summary,
            page.category,
            ...page.stats.flatMap((stat) => [stat.label, stat.value]),
            ...page.toc.map((item) => item.title),
            collectSearchText(page.content),
        ].join(' ');

        const pageEntry: DocSearchEntry = {
            key: page.id,
            pageId: page.id,
            sectionId: null,
            title: page.title,
            subtitle: page.category,
            body: pageBody,
            tokens: normalizeSearchText(`${page.title} ${pageBody}`),
        };

        const sectionEntries = page.toc.map((section) => {
            const body = `${page.title} ${page.summary} ${page.category} ${section.title} ${pageBody}`;

            return {
                key: `${page.id}/${section.id}`,
                pageId: page.id,
                sectionId: section.id,
                title: section.title,
                subtitle: page.title,
                body,
                tokens: normalizeSearchText(body),
            };
        });

        return [pageEntry, ...sectionEntries];
    });
}

function scoreSearchEntry(entry: DocSearchEntry, query: string, queryParts: string[]) {
    const title = normalizeSearchText(entry.title);
    const subtitle = normalizeSearchText(entry.subtitle);
    let score = 0;

    if (title === query) score += 120;
    if (title.startsWith(query)) score += 80;
    if (title.includes(query)) score += 50;
    if (subtitle.includes(query)) score += 25;
    if (entry.tokens.includes(query)) score += 15;

    for (const part of queryParts) {
        if (title.includes(part)) score += 16;
        else if (subtitle.includes(part)) score += 8;
        else if (entry.tokens.includes(part)) score += 4;
    }

    if (!entry.sectionId) score += 5;
    return score;
}

const commandGroups = [
    {
        title: 'Moderation',
        accent: 'text-muted-foreground',
        commands: [
            { name: 'KICK', args: '{ username: string, reason?: string }', description: 'Remove a player from the active server.' },
            { name: 'BAN', args: '{ username: string, reason?: string }', description: 'Ban a player through the Ro-Link moderation pipeline.' },
            { name: 'UNBAN', args: '{ username: string }', description: 'Revoke a previously issued ban.' },
        ],
    },
    {
        title: 'Server Control',
        accent: 'text-muted-foreground',
        commands: [
            { name: 'SHUTDOWN', args: '{ job_id?: string }', description: 'Shutdown one server or every active server when job_id is omitted.' },
            { name: 'UPDATE', args: '{}', description: 'Start the update flow for live servers before a release.' },
        ],
    },
    {
        title: 'Player Actions',
        accent: 'text-muted-foreground',
        commands: [
            { name: 'FLY / NOCLIP / INVISIBLE', args: '{ username: string }', description: 'Core utility actions commonly used during moderation.' },
            { name: 'SET_CHAR', args: '{ username: string, char_user: string }', description: 'Swap a player into another character model.' },
            { name: 'BRING', args: '{ username: string, moderator_roblox_username: string } or { usernames: string[], moderator_roblox_username: string }', description: 'Move one or more players to the moderator in their current live Roblox server. Pass usernames separated by commas or spaces, or use Global for everyone else in that server or Me to select the moderator. Every target must be in the same server.' },
            { name: 'TO', args: '{ username: string, moderator_roblox_username: string }', description: 'Move the moderator to one other player in the same live Roblox server. Supply a single username.' },
            { name: 'Custom misc actions', args: '{ username: string, ... }', description: 'Your dashboard may expose additional game-specific actions if your integration supports them.' },
        ],
    },
] as const;

const moduleDeveloperFunctions = [
    ['Module', 'table', 'Published marketplace module metadata for the currently running module.'],
    ['Config', 'table', 'Parsed CONFIG schema declared at the top of the uploaded module source.'],
    ['Settings', 'table', 'Per-server settings configured from the dashboard module install page.'],
    ['Services', 'table', 'Whitelisted Roblox services such as Players, HttpService, ReplicatedStorage, RunService, Workspace, Lighting, MessagingService, and ServerScriptService.'],
    ['RegisterCommand(commandName, handler)', 'function', 'Adds a custom command handler. Handlers receive command payload, context, and args.'],
    ['RegisterPanelCommand(definition, handler)', 'function', 'Registers a module command and exposes it in the in-game Cmds panel with title, description, target, and field metadata.'],
    ['OnAdminPanelOpened(handler)', 'function', 'Runs when an authorized user opens the in-game admin panel. Handler receives player, payload, and context.'],
    ['OnCommandBarOpened(handler)', 'function', 'Runs when an authorized user opens the in-game command bar. Handler receives player, payload, and context.'],
    ['SendBotMessage(target, user, channelId, content)', 'function', 'Sends a Discord bot message through Ro-Link after validating the server, channel, or member target.'],
    ['GetDiscordChannels()', 'function', 'Returns sendable Discord channels for the current server.'],
    ['GetUserData(user)', 'function', 'Returns Roblox user data, server role rank, and linked Discord user/member data when the user is linked.'],
    ['GetReports(options)', 'function', 'Reads reports for the current server. options can include status, limit, target, or reporter.'],
    ['GetReport(reportId)', 'function', 'Reads one report from the current server.'],
    ['CreateReport(body)', 'function', 'Creates a pending report and snapshots the reporter and reported player live servers with join links.'],
    ['UpdateReport(reportId, updates)', 'function', 'Edits report status, notes, target, reason, or moderator fields for the current server.'],
    ['CreateUI(target, functionOrTree, props)', 'function', 'Creates Roblox UI for one player, all players, or a target list. Installed modules should pass a function or UI tree table.'],
    ['_G.RoLinkModuleUI.Bind(guiObject, handler, options)', 'function', 'Binds client UI input from CreateUI instances back to server-side module code.'],
    ['FindPlayer(target)', 'function', 'Finds one live Roblox player by Player instance, username, or UserId.'],
    ['GetPlayers()', 'function', 'Returns the current live Players list.'],
    ['Notify(target, message, success)', 'function', 'Shows admin-panel feedback where the Studio package exposes the feedback remote.'],
    ['Log(...)', 'function', 'Prints a namespaced marketplace module log line.'],
] as const;

const guides: DocPage[] = [
    {
        id: 'getting-started',
        category: 'Platform',
        eyebrow: 'Platform Overview',
        title: 'Getting Started',
        summary: 'A full walkthrough of the Ro-Link rollout path, the systems involved, and the minimum requirements to get from install to first live command cleanly.',
        icon: Icons.Rocket,
        stats: [
            { label: 'Recommended flow', value: 'Discord -> Dashboard -> Roblox' },
            { label: 'First live test', value: 'After one server is active' },
            { label: 'Primary surfaces', value: 'Dashboard, installer plugin, Open Cloud' },
        ],
        toc: [
            { id: 'overview-platform', title: 'What Ro-Link manages' },
            { id: 'recommended-rollout', title: 'Recommended rollout order' },
            { id: 'prerequisites', title: 'Before you begin' },
            { id: 'working-areas', title: 'Where work happens' },
        ],
        content: (
            <div className="space-y-6">
                <SectionCard
                    id="overview-platform"
                    eyebrow="Overview"
                    title="What Ro-Link manages"
                    description="Ro-Link is not just a bot invite. It is a control surface that connects your Discord staff workflow, your dashboard configuration, and your live Roblox servers into one operational path."
                >
                    <div className="grid gap-4 xl:grid-cols-2 2xl:grid-cols-4">
                        {[
                            { icon: Icons.Server, title: 'Live server visibility', body: 'See active servers, inspect player rosters, and target individual jobs instead of moderating blind.' },
                            { icon: Icons.Shield, title: 'Moderation control', body: 'Issue moderation and utility actions from the dashboard or API without joining the experience manually.' },
                            { icon: Icons.Activity, title: 'Operational logging', body: 'Track what was sent, by whom, and when, so your staff team has an audit trail for reviews and reports.' },
                            { icon: Icons.Users, title: 'Staff workflow', body: 'Keep Discord staff, Roblox runtime, and dashboard configuration aligned around the same server record.' },
                        ].map((item) => {
                            const Icon = item.icon;
                            return (
                                <Card key={item.title} className="rounded-xl border border-border bg-muted p-5">
                                    <div className="inline-flex rounded-xl border border-border bg-muted p-3 text-foreground">
                                        <Icon className="h-5 w-5" />
                                    </div>
                                    <h3 className="mt-4 text-lg font-semibold text-foreground">{item.title}</h3>
                                    <p className="mt-2 text-sm leading-7 text-muted-foreground">{item.body}</p>
                                </Card>
                            );
                        })}
                    </div>
                </SectionCard>
                <SectionCard
                    id="recommended-rollout"
                    eyebrow="Rollout"
                    title="Recommended rollout order"
                    description="The cleanest setup sequence is to establish ownership and keys first, install the Ro-Link Studio plugin second, and only then test live commands. That prevents false negatives caused by missing runtime or permission gaps."
                >
                    <div className="grid gap-4 xl:grid-cols-2">
                        {[
                            ['01', 'Connect the Discord side', 'Invite Ro-Link, sign into the dashboard, and confirm you are operating on the correct Discord server before editing any configuration.'],
                            ['02', 'Collect Roblox identifiers', 'Gather the Place ID, Universe ID, and the correct owner-scoped Open Cloud key for the experience you are linking.'],
                            ['03', 'Run the installer plugin', 'Install the RoLink installer plugin in Roblox Studio, paste in your dashboard security key, and let it configure the bridge for you.'],
                            ['04', 'Run a controlled live test', 'Test a low-risk command or lookup first, confirm logging is correct, then move into day-to-day moderation use.'],
                        ].map(([step, title, body]) => (
                            <Card key={step} className="rounded-xl border border-border bg-background p-5">
                                <div className="text-[11px] font-bold text-foreground">{step}</div>
                                <h3 className="mt-3 text-lg font-semibold text-foreground">{title}</h3>
                                <p className="mt-2 text-sm leading-7 text-muted-foreground">{body}</p>
                            </Card>
                        ))}
                    </div>
                </SectionCard>

                <SectionCard
                    id="prerequisites"
                    eyebrow="Requirements"
                    title="Before you begin"
                    description="The fastest way to lose time during setup is to start without the correct ownership scope or without a live server available for testing. Make sure the basics below are settled before you continue."
                >
                    <Checklist
                        items={[
                            'A Discord server where Ro-Link is installed and where you have permission to configure it.',
                            'A Roblox experience that you own directly, or a group-owned experience where you can create owner-scoped credentials.',
                            'Access to Roblox Studio so you can run the installer plugin and publish a fresh build.',
                            'At least one runtime server you can start for live delivery testing after installation.',
                            'A plan for which staff roles should have moderation access before the dashboard goes live.',
                            'A release version you want staff and users to see on the landing page when update posts are published.',
                        ]}
                    />
                </SectionCard>

                <SectionCard
                    id="working-areas"
                    eyebrow="Navigation"
                    title="Where work happens"
                    description="Ro-Link operations are split across a few surfaces. Treat each surface as a dedicated job area rather than trying to do everything from one screen."
                >
                    <div className="grid gap-4 xl:grid-cols-3">
                        <ResourceCard href="/dashboard" icon={Icons.Server} title="Dashboard" description="Configure servers, inspect live activity, publish updates, and manage settings." />
                        <ResourceCard href="/posts" icon={Icons.Book} title="Update Posts" description="Review published release notes and verify that public versioning matches the latest rollout." />
                        <ResourceCard href="https://create.roblox.com/dashboard/creations/experiences" icon={Icons.Globe} title="Creator Dashboard" description="Use Roblox Creator Dashboard to collect identifiers and create the correct Open Cloud key." external />
                    </div>

                    <div className="mt-6">
                        <Callout title="Operational advice" tone="info">
                            Use a staging or private server for your first command tests whenever possible. It keeps staff training, version checks, and misc action validation away from public players while you finish the initial setup.
                        </Callout>
                    </div>
                </SectionCard>
            </div>
        ),
    },
    {
        id: 'dashboard-operations',
        category: 'Operations',
        eyebrow: 'Dashboard Operations',
        title: 'Dashboard Guide',
        summary: 'The dashboard is the operational core of Ro-Link. Use it to set up a server record, manage live runtime actions, inspect logs, and control public-facing release information.',
        icon: Icons.Settings,
        stats: [
            { label: 'Main job', value: 'Setup, live ops, release control' },
            { label: 'Best practice', value: 'Verify logs after every rollout' },
            { label: 'Release source', value: 'Update post version drives landing badge' },
        ],
        toc: [
            { id: 'dashboard-sections', title: 'Core dashboard areas' },
            { id: 'dashboard-teleport-commands', title: 'Bring and To commands' },
            { id: 'dashboard-permissions', title: 'Permissions and access' },
            { id: 'dashboard-release-flow', title: 'Publishing update posts' },
            { id: 'dashboard-playbook', title: 'Operational playbook' },
        ],
        content: (
            <div className="space-y-6">
                <SectionCard
                    id="dashboard-sections"
                    eyebrow="Navigation"
                    title="Core dashboard areas"
                    description="Each tab serves a different operational role. Staff teams work faster when they treat these areas as distinct workflows instead of mixing setup, moderation, and release work together."
                >
                    <div className="grid gap-4 xl:grid-cols-2 2xl:grid-cols-3">
                        {[
                            ['Server Setup', 'Store the Roblox-side identifiers and credentials needed for the selected Discord server.'],
                            ['Servers', 'Inspect live jobs, open a server, and act on the current players connected to that runtime.'],
                            ['Players / Misc', 'Run player-level actions and live utilities when your integration exposes them.'],
                            ['Logs', 'Review delivered commands, moderation actions, and operational history after each test or staff action.'],
                            ['Settings', 'Adjust configuration and use the removal controls when Ro-Link needs to be detached from a server.'],
                            ['Posts', 'Publish update posts, set a release version, and keep the landing page version marker aligned with the latest release.'],
                        ].map(([title, body]) => (
                            <Card key={title} className="rounded-xl border border-border bg-muted p-5">
                                <h3 className="text-lg font-semibold text-foreground">{title}</h3>
                                <p className="mt-2 text-sm leading-7 text-muted-foreground">{body}</p>
                            </Card>
                        ))}
                    </div>
                </SectionCard>

                <SectionCard
                    id="dashboard-teleport-commands"
                    eyebrow="Live Panel"
                    title="Bring and To commands"
                    description="Use Bring and To while you and your targets are in the same live Roblox server. From the dashboard overview, open Live Panel and use the command bar."
                >
                    <DataTable
                        headers={['Command', 'What it does']}
                        rows={[
                            ['Bring Alice, Bob', 'Moves Alice and Bob to you. Separate usernames with commas or spaces. If any target is outside your current server, the whole command is rejected.'],
                            ['Bring Global', 'Moves everyone else in your current server to you.'],
                            ['Bring Me', 'Selects your own Roblox character as the target.'],
                            ['To Alice', 'Moves you to Alice. Enter exactly one other player’s Roblox username.'],
                        ]}
                    />
                    <p className="text-sm leading-7 text-muted-foreground">
                        In Discord, open <InlineCode>/misc</InlineCode> and choose <strong>Bring</strong> or <strong>To</strong>. To run either command from Live Panel or Discord, link your Roblox account to Discord and make sure you have permission to use the command.
                    </p>
                </SectionCard>

                <SectionCard
                    id="dashboard-permissions"
                    eyebrow="Access Control"
                    title="Permissions and access"
                    description="Ro-Link should not be exposed to every staff member by default. Keep setup permissions narrow, and expand runtime permissions only to the people who actually need them."
                >
                    <div className="grid grid-cols-1 gap-6 *:min-w-0 xl:grid-cols-[1.1fr_0.9fr]">
                        <div className="space-y-4 text-sm leading-7 text-muted-foreground">
                            <p>Dashboard access should be limited to trusted Discord accounts that need to operate on the selected server. Separate configuration work from day-to-day moderation where possible.</p>
                            <p>If a staff member can publish updates, they should understand that the <InlineCode>Version</InlineCode> field is not cosmetic. The latest published update version is also what the landing page uses for its public release badge.</p>
                            <p>After permission changes, confirm that the affected user can still open the correct dashboard server and that the pages they should not control are no longer reachable.</p>
                        </div>

                        <Checklist
                            items={[
                                'Restrict setup credentials to owners or senior technical staff.',
                                'Use logs as part of routine moderation review, not only when something breaks.',
                                'Recheck release permissions before giving access to update post publishing.',
                                'When removing Ro-Link from a server, decide separately whether the bot should leave, data should be deleted, or both.',
                            ]}
                        />
                    </div>
                </SectionCard>

                <SectionCard
                    id="dashboard-release-flow"
                    eyebrow="Release Notes"
                    title="Publishing update posts"
                    description="Update posts are both public communication and release metadata. Keeping them structured makes the docs, posts page, and landing page feel consistent."
                >
                    <div className="grid grid-cols-1 gap-6 *:min-w-0 xl:grid-cols-[1fr_1fr]">
                        <Card className="space-y-4 rounded-xl border border-border bg-background p-5 text-sm leading-7 text-muted-foreground">
                            <h3 className="text-lg font-semibold text-foreground">Recommended publishing flow</h3>
                            <ol className="space-y-3">
                                <li>1. Set the version to the exact release you want exposed publicly, for example <InlineCode>V2.01.0</InlineCode>.</li>
                                <li>2. Write the title and summary around the actual release, not an internal task name.</li>
                                <li>3. Split notes into major features, minor updates, QOL changes, and bug fixes so staff and users can scan quickly.</li>
                                <li>4. Publish only after the release is live or your rollout plan is ready for public visibility.</li>
                            </ol>
                        </Card>

                        <Callout title="Version behavior" tone="success">
                            The landing page version badge reads from the newest published update post that contains a version. If you publish a post with an older or placeholder version, the public site will reflect that immediately.
                        </Callout>
                    </div>
                </SectionCard>
                <SectionCard
                    id="dashboard-playbook"
                    eyebrow="Operations"
                    title="Operational playbook"
                    description="A few basic habits keep the dashboard reliable during daily staff use and during releases."
                >
                    <Checklist
                        items={[
                            'Run a low-risk live action after any major config change so you know runtime delivery still works.',
                            'Check logs after publishing a release or using bulk moderation actions.',
                            'Use targeted server actions first before global actions when investigating a live issue.',
                            'Keep release versions consistent across update posts, changelogs, and any external announcements.',
                            'Revisit server settings whenever Roblox credentials or game ownership change.',
                            'Remove stale test data from old servers instead of leaving extra records attached forever.',
                        ]}
                    />
                </SectionCard>
            </div>
        ),
    },
    {
        id: 'roblox-configuration',
        category: 'Configuration',
        eyebrow: 'Roblox Configuration',
        title: 'Roblox Setup',
        summary: 'Collect the correct Roblox identifiers and create the right owner-scoped Open Cloud credential before you attempt runtime command delivery.',
        icon: Icons.Globe,
        stats: [
            { label: 'Required identifiers', value: 'Place ID + Universe ID' },
            { label: 'Credential scope', value: 'Owner or group owner' },
            { label: 'Delivery path', value: 'Open Cloud + MessagingService' },
        ],
        toc: [
            { id: 'roblox-identifiers', title: 'Experience identifiers' },
            { id: 'roblox-api-key', title: 'Open Cloud key' },
            { id: 'roblox-permissions', title: 'Required permissions' },
            { id: 'roblox-preflight', title: 'Preflight checks' },
        ],
        content: (
            <div className="space-y-6">
                <SectionCard
                    id="roblox-identifiers"
                    eyebrow="Identifiers"
                    title="Collect the experience identifiers first"
                    description="Ro-Link needs both the starting place and the universe-level experience record. These are not interchangeable, and using the wrong one usually shows up later as a failed lookup or delivery issue."
                >
                    <div className="grid grid-cols-1 gap-6 *:min-w-0 xl:grid-cols-2">
                        <Card className="space-y-4 rounded-xl border border-border bg-background p-5">
                            <h3 className="text-lg font-semibold text-foreground">Place ID</h3>
                            <p className="text-sm leading-7 text-muted-foreground">This is the ID of the starting place or specific place you are targeting from the Roblox game URL.</p>
                            <CodeBlock label="Roblox game URL">{'https://www.roblox.com/games/1234567890/Your-Game'}</CodeBlock>
                            <p className="text-sm leading-7 text-muted-foreground">In the example above, <InlineCode>1234567890</InlineCode> is the Place ID.</p>
                        </Card>

                        <Card className="space-y-4 rounded-xl border border-border bg-background p-5">
                            <h3 className="text-lg font-semibold text-foreground">Universe ID</h3>
                            <p className="text-sm leading-7 text-muted-foreground">Also called the Experience ID. This is what Open Cloud and many platform-level Roblox services use.</p>
                            <CodeBlock label="Creator Dashboard URL">{'https://create.roblox.com/dashboard/creations/experiences/9876543210/overview'}</CodeBlock>
                            <p className="text-sm leading-7 text-muted-foreground">In this example, <InlineCode>9876543210</InlineCode> is the Universe ID.</p>
                        </Card>
                    </div>
                </SectionCard>

                <SectionCard
                    id="roblox-api-key"
                    eyebrow="Credentials"
                    title="Create the Open Cloud key with the correct owner scope"
                    description="Most setup failures happen here. The key has to belong to the real experience owner, not just someone with edit permission."
                >
                    <div className="grid grid-cols-1 gap-6 *:min-w-0 xl:grid-cols-[1.1fr_0.9fr]">
                        <div className="space-y-4 text-sm leading-7 text-muted-foreground">
                            <p>Open the Roblox Creator Dashboard credentials screen and switch to the same owner context that owns the target experience. For a personal game, that means your personal owner scope. For a group game, switch to the group owner scope before creating the key.</p>
                            <p>A contributor-generated key with editing access can still fail with permission errors if it is not created under the true owner context. That distinction matters.</p>
                            <ExternalAnchor href="https://create.roblox.com/dashboard/open-cloud">Open Roblox Open Cloud credentials</ExternalAnchor>
                        </div>

                        <Callout title="Common failure mode" tone="warn">
                            If Roblox returns <InlineCode>PermissionDenied</InlineCode> or if actions never reach the game despite valid-looking config, re-check the credential owner scope before investigating anything else.
                        </Callout>
                    </div>
                </SectionCard>

                <SectionCard
                    id="roblox-permissions"
                    eyebrow="Permissions"
                    title="Required Open Cloud permissions"
                    description="Keep the permission set tight, but make sure the services Ro-Link needs are actually granted on the created key."
                >
                    <DataTable
                        headers={['Service', 'Permission', 'Why it matters']}
                        rows={[
                            ['Messaging Service', 'Publish', 'Used to queue commands and signals toward live Roblox servers.'],
                            ['User API', 'Read', 'Used for Roblox-side identity lookups and validation flows.'],
                            ['Universe scope', 'Target experience', 'The key must be restricted to the experience you actually intend to control.'],
                        ]}
                    />
                    <div className="mt-6">
                        <Callout title="Scope carefully" tone="info">
                            Restrict the key to the intended experience instead of creating a broad key for every project you own. It reduces the blast radius if the credential ever has to be rotated.
                        </Callout>
                    </div>
                </SectionCard>

                <SectionCard
                    id="roblox-preflight"
                    eyebrow="Verification"
                    title="Preflight checks before installation"
                    description="Run these checks before you paste any values into the dashboard. It is faster than debugging a full install with one bad identifier."
                >
                    <Checklist
                        items={[
                            'The Place ID opens the correct Roblox game page.',
                            'The Universe ID matches the same experience in Creator Dashboard.',
                            'The Open Cloud key is owner-scoped to the same experience.',
                            'Messaging Service publish permission is present on the credential.',
                            'You know which live server you will use for the first delivery test.',
                            'You have a safe user or staff account ready for a low-risk command test.',
                        ]}
                    />
                </SectionCard>
            </div>
        ),
    },
    {
        id: 'installation',
        category: 'Configuration',
        eyebrow: 'Game Installation',
        title: 'Installer Plugin',
        summary: 'Use the RoLink installer plugin, publish the game, and run a controlled live verification so you know the runtime is really attached before staff start using it.',
        icon: Icons.Book,
        stats: [
            { label: 'Install method', value: 'Roblox Studio plugin' },
            { label: 'Security input', value: 'Dashboard security key' },
            { label: 'Runtime requirement', value: 'Published server build' },
        ],
        toc: [
            { id: 'installation-plugin', title: 'Install the plugin' },
            { id: 'installation-config', title: 'Configuration values' },
            { id: 'installation-publish', title: 'Publish checklist' },
            { id: 'installation-verify', title: 'Live verification' },
        ],
        content: (
            <div className="space-y-6">
                <SectionCard
                    id="installation-plugin"
                    eyebrow="Runtime"
                    title="Install the RoLink Studio plugin"
                    description="Use the installer plugin to place and configure the Ro-Link bridge in Studio instead of wiring the integration by hand."
                >
                    <div className="space-y-5">
                        <ResourceCard
                            href={INSTALLER_PLUGIN_URL}
                            icon={Icons.Book}
                            title="RoLink installer"
                            description="Open the Creator Store listing for the official Ro-Link installer plugin."
                            external
                        />
                        <p className="text-sm leading-7 text-muted-foreground">
                            After installing it in Studio, open the plugin from the <InlineCode>Plugins</InlineCode> tab and follow its setup flow. The plugin is now the supported installation path for the runtime bridge.
                        </p>
                    </div>
                </SectionCard>

                <SectionCard
                    id="installation-config"
                    eyebrow="Configuration"
                    title="Use the right value in the right field"
                    description="Ro-Link uses a dashboard-generated security key inside the installer plugin. Do not paste the raw Open Cloud credential into random plugin or script fields unless the setup flow explicitly asks for it."
                >
                    <DataTable
                        headers={['Field', 'Source', 'Notes']}
                        rows={[
                            ['Security key', 'Ro-Link dashboard server setup', 'This is the value you paste into the installer plugin when it asks to connect your game.'],
                            ['Plugin setup flow', 'RoLink installer', 'Let the plugin place and configure the runtime bridge instead of creating scripts manually.'],
                            ['Open Cloud key', 'Roblox Creator Dashboard', 'Keep this in server configuration. It is not a replacement for the dashboard security key.'],
                        ]}
                    />
                    <div className="mt-6">
                        <Callout title="Keep credentials separated" tone="warn">
                            The Open Cloud credential and the dashboard security key serve different jobs. Mixing them is a common setup mistake and can expose a more sensitive credential in the wrong place.
                        </Callout>
                    </div>
                </SectionCard>
                <SectionCard
                    id="installation-publish"
                    eyebrow="Deployment"
                    title="Publish checklist"
                    description="Runtime changes do not exist for live servers until you publish. Treat publication as part of the install, not as an optional extra step."
                >
                    <Checklist
                        items={[
                            'Install the official RoLink installer plugin from the Creator Store.',
                            'Open the plugin in Studio and paste the dashboard security key when prompted.',
                            'Let the plugin finish placing and configuring the bridge files for your game.',
                            'Publish the latest Studio build to Roblox.',
                            'Open or restart a test server after publishing so the new plugin-installed bridge actually runs.',
                            'Confirm the dashboard server record contains the correct Place ID, Universe ID, and credentials.',
                            'Enable HTTP Requests and API Services in Game Settings if your Studio/project setup still requires it.',
                        ]}
                    />
                </SectionCard>

                <SectionCard
                    id="installation-verify"
                    eyebrow="Validation"
                    title="Run a live verification pass"
                    description="A successful install is one that can be observed end-to-end: dashboard or API action accepted, live server receives it, and the result appears in logs."
                >
                    <div className="grid grid-cols-1 gap-6 *:min-w-0 xl:grid-cols-[1.05fr_0.95fr]">
                        <Card className="rounded-xl border border-border bg-background p-5">
                            <h3 className="text-lg font-semibold text-foreground">Suggested first test</h3>
                            <ol className="mt-4 space-y-3 text-sm leading-7 text-muted-foreground">
                                <li>1. Start one controlled server.</li>
                                <li>2. Open the dashboard server view and confirm the live job is visible.</li>
                                <li>3. Run a low-risk action such as a lookup or a harmless misc action.</li>
                                <li>4. Confirm the expected result appears in the game and in dashboard logs.</li>
                                <li>5. Only after that should you move on to broader staff use.</li>
                            </ol>
                        </Card>

                        <Callout title="If the command does not land" tone="info">
                            Check three things in order: whether a live server is actually running the latest plugin-installed bridge, whether the server config still matches the correct experience, and whether the Open Cloud key was created under the true owner scope.
                        </Callout>
                    </div>
                </SectionCard>
            </div>
        ),
    },
    {
        id: 'public-api',
        category: 'Developer',
        eyebrow: 'Developer API',
        title: 'Public API',
        summary: 'Use the Ro-Link API to look up Roblox users, resolve verified account mappings, and send server commands from external systems such as control panels or Discord automation.',
        icon: Icons.Terminal,
        stats: [
            { label: 'Auth header', value: 'x-api-key' },
            { label: 'Lookup scope', value: 'Connected server only' },
            { label: 'Best use case', value: 'Controlled external automation' },
        ],
        toc: [
            { id: 'api-auth', title: 'Authentication' },
            { id: 'api-user', title: 'GET /user' },
            { id: 'api-lookup', title: 'GET /lookup' },
            { id: 'api-command', title: 'POST /command' },
            { id: 'api-reference', title: 'Command reference' },
            { id: 'api-limits', title: 'Limits and responses' },
        ],
        content: (
            <div className="space-y-6">
                <SectionCard
                    id="api-auth"
                    eyebrow="Authentication"
                    title="Authenticate every request with your server key"
                    description="External API requests should be treated as privileged actions. Store the key securely, rotate it when needed, and never embed it in public client-side code."
                >
                    <div className="grid grid-cols-1 gap-6 *:min-w-0 xl:grid-cols-[1.1fr_0.9fr]">
                        <div className="space-y-4">
                            <CodeBlock label="Required header">{'x-api-key: rl_xxxxxxxxxxxxx'}</CodeBlock>
                            <CodeBlock label="Example curl">{'curl -H "x-api-key: rl_xxxxxxxxxxxxx" "https://rolink.cloud/api/v1/user?username=Roblox"'}</CodeBlock>
                        </div>
                        <Callout title="Server-side only" tone="warn">
                            Keep the API key on your backend or secured automation layer. Do not expose it in browser bundles, public repos, or client scripts.
                        </Callout>
                    </div>
                </SectionCard>

                <SectionCard
                    id="api-user"
                    eyebrow="Endpoint"
                    title="GET /user"
                    description="Resolve a Roblox username into player profile details through the Ro-Link API surface."
                >
                    <CodeBlock label="Request">{'GET https://rolink.cloud/api/v1/user?username=Roblox'}</CodeBlock>
                    <div className="mt-6">
                        <DataTable headers={['Parameter', 'Type', 'Required', 'Description']} rows={[['username', 'string', 'Yes', 'The exact Roblox username to resolve.']]} />
                    </div>
                    <div className="mt-6">
                        <CodeBlock label="Example response">
                            {`{
  "id": 1,
  "name": "Roblox",
  "displayName": "Roblox",
  "hasVerifiedBadge": true,
  "isBanned": false,
  "description": "The official Roblox account."
}`}
                        </CodeBlock>
                    </div>
                </SectionCard>

                <SectionCard
                    id="api-lookup"
                    eyebrow="Endpoint"
                    title="GET /lookup"
                    description="Look up a user by Discord or Roblox identity. The response includes linked account details, server-scoped logs and moderation history, Ro-Link/DGSU/server-staff flags, and live presence for the game connected to your server key."
                >
                    <CodeBlock label="Request">{'GET https://rolink.cloud/api/v1/lookup?discordId=123456789'}</CodeBlock>
                    <div className="mt-6">
                        <DataTable
                            headers={['Parameter', 'Type', 'Required', 'Description']}
                            rows={[
                                ['discordId', 'string', 'One of these', 'Find the linked Roblox account for a Discord user.'],
                                ['robloxId', 'string', 'One of these', 'Find the linked Discord account for a Roblox user ID.'],
                                ['robloxUsername', 'string', 'One of these', 'Resolve using a Roblox username instead of a numeric ID.'],
                                ['userId', 'string', 'Alias', 'Alias of robloxId for Roblox/server integrations.'],
                                ['username or user', 'string', 'Alias', 'Alias of robloxUsername.'],
                                ['limit', 'number', 'No', 'Maximum logs and moderation entries to return (default 50, maximum 100).'],
                            ]}
                        />
                    </div>
                    <div className="mt-6">
                        <DataTable
                            headers={['Response field', 'Description']}
                            rows={[
                                ['serverId / linked / verified', 'The API-key server ID and whether a Ro-Link verified identity mapping exists.'],
                                ['discordId / robloxId / robloxUsername', 'Backward-compatible top-level linked identity values.'],
                                ['user / verifiedUser', 'Roblox public profile and the verified Discord-to-Roblox mapping.'],
                                ['discordUser / discordMember', 'Discord account details and membership details for the API-key server.'],
                                ['serverRank / permissions', 'Server roles, ownership/admin state, and effective Ro-Link dashboard permissions.'],
                                ['logs', 'Recent logs targeting any resolved identity for this user in the API-key server.'],
                                ['pastModeration', 'The user logs whose actions represent bans, kicks, mutes, timeouts, warnings, or soft-bans.'],
                                ['roles', 'Boolean Ro-Link staff, DGSU-banned, and current-server-staff indicators.'],
                                ['dgsu', 'DGSU status plus matched target type and classification timestamp.'],
                                ['presence', 'Whether the user is in a connected live server, their job/player data, and connected Roblox game.'],
                            ]}
                        />
                    </div>
                    <div className="mt-6">
                        <CodeBlock label="Roblox server Luau">
{`local HttpService = game:GetService("HttpService")

local API_URL = "https://rolink.cloud/api/v1/lookup"
local SERVER_API_KEY = "rl_xxxxxxxxxxxxx"

local function lookupUser(queryName: string, queryValue: string | number)
    local url = API_URL
        .. "?" .. HttpService:UrlEncode(queryName)
        .. "=" .. HttpService:UrlEncode(tostring(queryValue))
        .. "&limit=50"

    local response = HttpService:RequestAsync({
        Url = url,
        Method = "GET",
        Headers = {
            ["x-api-key"] = SERVER_API_KEY,
            ["Accept"] = "application/json",
        },
    })

    local body = HttpService:JSONDecode(response.Body)
    if not response.Success then
        error(body.message or body.error or ("Lookup failed with HTTP " .. response.StatusCode))
    end

    return body
end

local result = lookupUser("robloxId", 1234567)
print(result.user.robloxUsername, result.roles.serverStaff, result.presence.inGame)`}
                        </CodeBlock>
                    </div>
                    <div className="mt-6">
                        <CodeBlock label="Example response">
{`{
  "serverId": "123456789012345678",
  "linked": true,
  "verified": true,
  "discordId": "953414442060746854",
  "robloxId": "1234567",
  "robloxUsername": "RobloxPlayer",
  "user": {
    "robloxId": "1234567",
    "robloxUsername": "RobloxPlayer",
    "displayName": "Player",
    "description": "Roblox profile description",
    "createdAt": "2020-01-01T00:00:00.000Z",
    "robloxBanned": false
  },
  "verifiedUser": {
    "discordId": "953414442060746854",
    "robloxId": "1234567",
    "robloxUsername": "RobloxPlayer"
  },
  "discordUser": {
    "id": "953414442060746854",
    "username": "example",
    "globalName": "Example User",
    "avatar": "avatar_hash",
    "discriminator": "0"
  },
  "discordUsers": [{ "id": "953414442060746854", "username": "example" }],
  "discordMember": {
    "nick": "Example",
    "joinedAt": "2024-01-01T00:00:00.000Z",
    "roleIds": ["987654321098765432"]
  },
  "serverRank": {
    "highestPosition": 10,
    "highestRole": { "id": "987654321098765432", "name": "Moderator", "position": 10, "color": 3447003 },
    "roles": [{ "id": "987654321098765432", "name": "Moderator", "position": 10, "color": 3447003 }],
    "isOwner": false,
    "isAdmin": false,
    "inServer": true
  },
  "permissions": {
    "can_access_dashboard": true,
    "can_access_live_panel": true,
    "can_kick": true,
    "can_ban": true,
    "can_timeout": false,
    "can_mute": false,
    "can_lookup": true,
    "can_manage_settings": false,
    "can_manage_reports": false,
    "can_view_logs": true,
    "can_view_runtime_logs": false,
    "can_manage_staff_notes": false,
    "allowed_misc_cmds": [],
    "is_admin": false
  },
  "logs": [{
    "id": "log-uuid",
    "action": "BAN",
    "target": "RobloxPlayer",
    "moderator": "ExampleModerator",
    "timestamp": "2026-08-25T00:00:00.000Z"
  }],
  "pastModeration": [{
    "id": "log-uuid",
    "action": "BAN",
    "target": "RobloxPlayer",
    "moderator": "ExampleModerator",
    "timestamp": "2026-08-25T00:00:00.000Z"
  }],
  "roles": { "roLinkStaff": false, "dgsuBanned": false, "serverStaff": true },
  "dgsu": { "banned": false, "targetType": null, "createdAt": null },
  "presence": {
    "inGame": true,
    "jobId": "roblox-job-id",
    "player": {
      "username": "RobloxPlayer",
      "displayName": "Player",
      "userId": "1234567",
      "avatarUrl": "https://www.roblox.com/headshot-thumbnail/image?userId=1234567"
    },
    "game": { "placeId": "123", "universeId": "456", "name": "Example Game" }
  }
}`}
                        </CodeBlock>
                    </div>
                    <Callout title="Server-scoped data">
                        Logs, moderation, staff permissions, and live presence are limited to the Discord server and Roblox experience belonging to the supplied server API key.
                    </Callout>
                </SectionCard>

                <SectionCard
                    id="api-command"
                    eyebrow="Endpoint"
                    title="POST /command"
                    description="Queue moderation or server actions toward your live runtime. A successful API response means Ro-Link accepted the command, not that the game already finished executing it."
                >
                    <CodeBlock label="Request">{'POST https://rolink.cloud/api/v1/command'}</CodeBlock>
                    <div className="mt-6">
                        <DataTable
                            headers={['Field', 'Type', 'Required', 'Description']}
                            rows={[
                                ['command', 'string', 'Yes', 'The action name. Use the documented command spelling.'],
                                ['args', 'object', 'Yes', 'Command-specific arguments passed to the runtime.'],
                                ['moderator', 'string', 'No', 'Optional actor label stored in logs and moderation history.'],
                            ]}
                        />
                    </div>
                    <div className="mt-6">
                        <CodeBlock label="Example payload">
                            {`{
  "command": "KICK",
  "moderator": "AdminBot",
  "args": {
    "username": "Exploiter123",
    "reason": "Flying detected by anti-cheat"
  }
}`}
                        </CodeBlock>
                    </div>
                </SectionCard>
                <SectionCard
                    id="api-reference"
                    eyebrow="Reference"
                    title="Command reference"
                    description="Use the command matrix below as the baseline. Your dashboard can expose additional game-specific misc actions, but external callers should stay within the documented contract unless your integration explicitly supports more."
                >
                    <div className="space-y-4">
                        {commandGroups.map((group) => (
                            <div key={group.title} className="overflow-hidden rounded-xl border border-border bg-background">
                                <div className="border-b border-border px-5 py-4">
                                    <h3 className={cn('text-lg font-semibold', group.accent)}>{group.title}</h3>
                                </div>
                                <div className="divide-y divide-border">
                                    {group.commands.map((command) => (
                                        <div key={command.name} className="px-5 py-4">
                                            <div className="flex flex-col gap-2 xl:flex-row xl:items-start xl:justify-between">
                                                <div>
                                                    <div className="inline-flex rounded-lg border border-border bg-muted px-2.5 py-1 font-mono text-xs font-bold text-foreground">
                                                        {command.name}
                                                    </div>
                                                    <p className="mt-3 text-sm leading-7 text-muted-foreground">{command.description}</p>
                                                </div>
                                                <code className="rounded-xl border border-border bg-muted px-3 py-2 font-mono text-xs text-muted-foreground">
                                                    args: {command.args}
                                                </code>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        ))}
                    </div>
                </SectionCard>

                <SectionCard
                    id="api-limits"
                    eyebrow="Responses"
                    title="Limits, delivery, and best practices"
                    description="The API can only move as fast as the Roblox runtime and MessagingService pipeline allow. Design your automation around queued delivery rather than assuming instant execution."
                >
                    <div className="space-y-6">
                        <Callout title="MessagingService throughput" tone="warn">
                            Avoid blasting a large number of commands in a short window. For most workflows, queueing and spacing requests is safer than sending bursts and assuming every command will land immediately.
                        </Callout>

                        <DataTable
                            headers={['HTTP status', 'Meaning', 'Recommended response']}
                            rows={[
                                ['200', 'The request was accepted by Ro-Link.', 'Check logs or runtime effects for the actual execution result.'],
                                ['401', 'The API key is missing or invalid.', 'Verify the server key and confirm the header name is exactly x-api-key.'],
                                ['403', 'The key is valid but not allowed to perform the action.', 'Re-check server configuration and key scope.'],
                                ['404', 'The requested record or route was not found.', 'Validate the endpoint, slug, or identifier you passed.'],
                                ['429', 'You are sending requests too aggressively.', 'Back off, queue locally, and retry more slowly.'],
                            ]}
                        />
                    </div>
                </SectionCard>
            </div>
        ),
    },
    {
        id: 'module-developer-api',
        category: 'Developer',
        eyebrow: 'Module Runtime',
        title: 'Module Developer API',
        summary: 'Use this page to understand what a Ro-Link module file looks like, how dashboard settings reach Roblox, and which context helpers are available for commands, reports, Discord messages, user data, and player UI.',
        icon: Icons.Terminal,
        stats: [
            { label: 'Runtime object', value: 'context' },
            { label: 'Upload surface', value: 'Management portal' },
            { label: 'Loaded by', value: 'Roblox admin panel' },
        ],
        toc: [
            { id: 'module-api-overview', title: 'How modules work' },
            { id: 'module-api-config', title: 'Configuration' },
            { id: 'module-api-live-inputs', title: 'Live input dropdowns' },
            { id: 'module-api-functions', title: 'Context functions' },
            { id: 'module-api-command-panel', title: 'Cmds panel commands' },
            { id: 'module-api-reports', title: 'Reports data' },
            { id: 'module-api-discord', title: 'Discord messages' },
            { id: 'module-api-user-data', title: 'Linked users' },
            { id: 'module-api-lifecycle', title: 'Lifecycle hooks' },
            { id: 'module-api-ui', title: 'CreateUI' },
            { id: 'module-api-example', title: 'Full example' },
        ],
        content: (
            <div className="space-y-6">
                <SectionCard
                    id="module-api-overview"
                    eyebrow="Structure"
                    title="How a marketplace module runs"
                    description="A module is uploaded once, reviewed by staff, enabled per Discord server, then installed into Roblox by the Studio plugin. The uploaded Luau returns a table of hooks and commands. Ro-Link provides the context object at runtime."
                >
                    <a className="underline underline-offset-4" href="/docs#dashboard-widgets">Build a dashboard widget for your module</a>
                    <InfoGrid
                        items={[
                            {
                                meta: 'You upload',
                                title: 'Module source',
                                description: 'The Luau file contains an optional CONFIG table and returns Init, Commands, LiveConfig, and other handlers.',
                            },
                            {
                                meta: 'Server owners set',
                                title: 'Dashboard config',
                                description: 'Each Discord server can save different settings for the same published module from Dashboard > Modules.',
                            },
                            {
                                meta: 'Roblox receives',
                                title: 'Runtime context',
                                description: 'When the admin panel loads the module, Ro-Link passes context, settings, APIs, report helpers, Discord helpers, and UI helpers.',
                            },
                        ]}
                    />

                    <div className="grid grid-cols-1 gap-6 *:min-w-0 xl:grid-cols-[0.9fr_1.1fr]">
                        <div className="space-y-5">
                            <StepList
                                steps={[
                                    {
                                        title: 'Declare CONFIG only for dashboard fields.',
                                        description: 'CONFIG describes the form Ro-Link should show. It is schema, not live game state.',
                                    },
                                    {
                                        title: 'Return a module table.',
                                        description: 'Put startup work in Init and command handlers in Commands or RegisterPanelCommand.',
                                    },
                                    {
                                        title: 'Use context for every Ro-Link action.',
                                        description: 'The context object is the stable bridge to Discord, reports, players, notifications, and module UI.',
                                    },
                                ]}
                            />
                            <Callout title="Keep these separate" tone="info">
                                <InlineCode>context.Config</InlineCode> is the field schema. <InlineCode>context.Settings</InlineCode> is the saved value for the current Discord server. Use <InlineCode>settings</InlineCode> or <InlineCode>context.Settings</InlineCode> when your module needs an actual configured value.
                            </Callout>
                        </div>
                        <CodeBlock label="Minimal module shape">
                            {`CONFIG = {
    Version = "1.0.0",
    Debug_UI = {
        Short_Description = "Show extra module UI.",
        Type = "Bool",
        Default = true,
        Options = {}
    },
    Theme = {
        Short_Description = "Dashboard-selected module theme.",
        Type = "Dropdown",
        Default = "Sky",
        Options = { "Sky", "Emerald", "Amber" }
    },
    Welcome_Message = {
        Short_Description = "Message shown by the module.",
        Type = "String",
        Default = "Welcome to the server.",
        Options = {}
    },
    Announcement = {
        Short_Description = "Message to send immediately to live servers.",
        Type = "String",
        Default = "",
        LIVE = true,
        ButtonText = "Send",
        Options = {}
    },
    Max_Open_Reports = {
        Short_Description = "Maximum open reports to show in module UI.",
        Type = "Integer",
        Default = 10,
        Options = {}
    }
}

return {
    Init = function(context, settings)
        context.Log("Loaded", context.Module.name, context.Settings.Debug_UI)
    end,

    Commands = {
        hello = function(command, context, args)
            context.Log("Hello command ran", command, args)
        end
    }
}`}
                        </CodeBlock>
                    </div>
                </SectionCard>

                <SectionCard
                    id="module-api-config"
                    eyebrow="Configuration"
                    title="Get module config from Ro-Link"
                    description="A module declares configurable fields with CONFIG. Ro-Link turns that schema into a per-server dashboard form, saves the selected values, then passes those saved values back into Roblox."
                >
                    <InfoGrid
                        columns="md:grid-cols-2"
                        items={[
                            {
                                meta: 'Schema',
                                title: 'CONFIG lives at the top of the file',
                                description: 'Ro-Link reads CONFIG before the module runs so it can build the dashboard form and know which fields are live actions.',
                            },
                            {
                                meta: 'Values',
                                title: 'Settings arrive at runtime',
                                description: 'Saved values are passed to Init as settings and are also available at context.Settings while commands and hooks run.',
                            },
                        ]}
                    />

                    <div className="grid grid-cols-1 gap-6 *:min-w-0 xl:grid-cols-[0.95fr_1.05fr]">
                        <div className="space-y-5">
                            <Checklist
                                items={[
                                    'Declare a top-level CONFIG table in the uploaded module source.',
                                    'Use Bool, Dropdown, CheckBoxes, Color Wheel, Integer, String, Player, Server, or Group field types.',
                                    'Set LIVE = true on a field when the dashboard should show a send button instead of saving the value.',
                                    'Server managers open Dashboard > Modules, choose the module, select Configure, then save the module config for that Discord server.',
                                    'Read saved values in Roblox from context.Settings or from the second settings argument passed to Init.',
                                    'Use context.Config only for schema metadata such as field type, default value, options, and description.',
                                ]}
                            />
                            <Callout title="Settings are per server" tone="info">
                                The same published module can have different saved config values on different Discord servers. Always read the values from the runtime context instead of hard-coding dashboard choices in the module source.
                            </Callout>
                            <DataTable
                                headers={['Field type', 'Dashboard control', 'Runtime value']}
                                rows={[
                                    ['Bool', 'Toggle', 'true or false'],
                                    ['Dropdown', 'Single select menu', 'Selected option string'],
                                    ['CheckBoxes', 'Multi-select list', 'Array-like table of selected values'],
                                    ['Color Wheel', 'Color picker', 'Selected color value'],
                                    ['Integer', 'Number input', 'Number'],
                                    ['String', 'Text input', 'String'],
                                    ['Player', 'Searchable Roblox/live player dropdown', 'String or selected player object'],
                                    ['Server', 'Searchable live server dropdown', 'String or selected server object'],
                                    ['Group', 'Nested field container', 'Object with subfield values'],
                                ]}
                            />
                        </div>
                        <CodeBlock label="Read saved module config">
                            {`return {
    Init = function(context, settings)
        local debugEnabled = settings.Debug_UI
        local theme = context.Settings.Theme

        if debugEnabled then
            context.Log("Debug UI enabled with theme", theme)
        end
    end,

    Commands = {
        theme = function(command, context)
            return context.Notify(command.Player, "Theme: " .. tostring(context.Settings.Theme), true)
        end
    }
}`}
                        </CodeBlock>
                    </div>
                </SectionCard>

                <SectionCard
                    id="module-api-live-inputs"
                    eyebrow="Live Config"
                    title="Use live player and server dropdowns"
                    description="Live config fields can use special Player and Server inputs. These are meant for one-off dashboard actions: the value is sent to running Roblox servers, not saved into context.Settings."
                >
                    <InfoGrid
                        columns="md:grid-cols-2"
                        items={[
                            {
                                meta: 'Server input',
                                title: 'Type = "Server"',
                                description: 'Shows a searchable list of live Roblox jobs for the current Discord server. The selected value includes jobId, label, playerCount, updatedAt, and source.',
                            },
                            {
                                meta: 'Player input',
                                title: 'Type = "Player"',
                                description: 'Shows a searchable player picker. By default it lists players currently in live servers, and it can be scoped to a selected server with ReferenceKey.',
                            },
                        ]}
                    />

                    <DataTable
                        headers={['Property', 'Accepted values', 'Use']}
                        rows={[
                            ['Type', 'Player, User, RobloxPlayer, PlayerDropdown', 'Creates a player search dropdown.'],
                            ['Type', 'Server, LiveServer, ServerDropdown, JobId', 'Creates a live server search dropdown.'],
                            ['OptionSource', 'live-players, current-players, all-live-players', 'Player dropdown backed by all currently live players. This is the default for Type = Player.'],
                            ['OptionSource', 'live-server-players, selected-server-players, job-players', 'Player dropdown backed only by the server selected in ReferenceKey.'],
                            ['OptionSource', 'roblox-users, users', 'Player dropdown backed by Roblox user search instead of current live players.'],
                            ['OptionSource', 'live-servers, servers, jobs', 'Server dropdown backed by currently live Roblox servers. This is the default for Type = Server.'],
                            ['ReferenceKey', 'Any field key in the same live action', 'Lets a player dropdown read the selected server jobId from another input. Also accepted as DependsOn, ServerField, SourceField, or Reference.'],
                        ]}
                    />

                    <div className="grid grid-cols-1 gap-6 *:min-w-0 xl:grid-cols-2">
                        <CodeBlock label="Live action with server and player pickers">
                            {`CONFIG = {
    Teleport_Admin = {
        Label = "Teleport admin to player",
        Short_Description = "Choose a live server and one player in that server.",
        Type = "Group",
        LIVE = true,
        ButtonText = "Teleport",
        Fields = {
            Target_Server = {
                Label = "Live server",
                Type = "Server",
                OptionSource = "live-servers"
            },
            Target_Player = {
                Label = "Player in server",
                Type = "Player",
                OptionSource = "live-server-players",
                ReferenceKey = "Target_Server"
            }
        }
    }
}

return {
    LiveConfig = {
        Teleport_Admin = function(command, context, value)
            local selectedServer = value.Target_Server
            local selectedPlayer = value.Target_Player

            context.Log("Server job:", selectedServer.jobId)
            context.Log("Player:", selectedPlayer.username, selectedPlayer.userId)
        end
    }
}`}
                        </CodeBlock>
                        <CodeBlock label="Value received by LiveConfig">
                            {`-- Server dropdown value
{
    jobId = "roblox-job-id",
    value = "roblox-job-id",
    label = "Server ABC12345",
    playerCount = 8,
    updatedAt = "2026-05-30T10:15:00.000Z",
    source = "live-servers"
}

-- Player dropdown value
{
    username = "PlayerName",
    displayName = "Display Name",
    userId = "123456789",
    avatarUrl = "https://...",
    jobId = "roblox-job-id",
    value = "PlayerName",
    label = "PlayerName",
    source = "live-server-players"
}`}
                        </CodeBlock>
                    </div>

                    <Callout title="Live actions are broadcast to live servers" tone="warn">
                        Pressing the live button queues a <InlineCode>MODULE_LIVE</InlineCode> command for the server&apos;s live Roblox jobs. If your action should only affect the selected job, check <InlineCode>value.Target_Server.jobId</InlineCode> inside the handler and ignore commands running on other jobs.
                    </Callout>
                </SectionCard>

                <SectionCard
                    id="module-api-functions"
                    eyebrow="Reference"
                    title="Context functions and fields"
                    description="Every module receives a context table. Treat it as the module API: read settings from it, call helpers from it, and avoid reaching into Ro-Link internals directly."
                >
                    <DataTable
                        headers={['Where you are', 'Arguments you get', 'Use it for']}
                        rows={[
                            ['Init', 'context, settings', 'Startup work, event hooks, panel commands, cached setup.'],
                            ['Commands handler', 'command, context, args', 'Run a command from Roblox and respond with Notify, reports, or Discord messages.'],
                            ['RegisterPanelCommand handler', 'command, commandContext, args', 'Handle a command launched from the in-game Cmds panel.'],
                            ['LiveConfig handler', 'command, context, value', 'React to a live dashboard action without saving the value as a setting.'],
                            ['Lifecycle hook', 'player, payload, hookContext', 'Refresh UI or audit when an admin opens the panel or command bar.'],
                        ]}
                    />
                    <DataTable
                        headers={['Name', 'Type', 'Description']}
                        rows={moduleDeveloperFunctions.map((row) => [...row])}
                    />
                </SectionCard>

                <SectionCard
                    id="module-api-command-panel"
                    eyebrow="Commands"
                    title="Register commands in the in-game Cmds panel"
                    description="Use RegisterPanelCommand when a marketplace module command should be discoverable from the admin command bar. RegisterCommand still works for direct command handling; RegisterPanelCommand adds the UI metadata the command bar needs."
                >
                    <CodeBlock label="RegisterPanelCommand">
                        {`return {
    Init = function(context)
        context.RegisterPanelCommand({
            Name = "flag_report",
            Title = "Flag Report",
            Description = "Add a moderator note to a report.",
            Category = "Reports",
            TargetRequired = false,
            Fields = {
                { id = "reportId", label = "Report ID", required = true },
                { id = "note", label = "Note", required = true, multiline = true }
            }
        }, function(command, commandContext, args)
            return commandContext.UpdateReport(args.reportId, {
                moderatorNote = args.note
            })
        end)
    end
}`}
                    </CodeBlock>
                </SectionCard>

                <SectionCard
                    id="module-api-reports"
                    eyebrow="Reports"
                    title="Read and edit reports for the current server"
                    description="Report helpers call the Ro-Link game-admin API with the configured server key, so modules can only access reports that belong to the Discord server attached to the running Roblox server."
                >
                    <div className="grid grid-cols-1 gap-6 *:min-w-0 xl:grid-cols-2">
                        <CodeBlock label="Read reports">
                            {`local ok, reports = context.GetReports({
    status = "PENDING",
    limit = 25,
    target = "PlayerName"
})

if ok then
    for _, report in ipairs(reports) do
        context.Log(report.id, report.reported_roblox_username, report.reason)
    end
end`}
                        </CodeBlock>
                        <CodeBlock label="Update a report">
                            {`local ok, report = context.UpdateReport(reportId, {
    status = "RESOLVED",
    moderatorId = tostring(player.UserId),
    moderatorNote = "Resolved by module command."
})

if ok then
    context.Log("Updated report", report.id)
end`}
                        </CodeBlock>
                        <CodeBlock label="Handle live config actions">
                            {`CONFIG = {
    Announcement = {
        Short_Description = "Send an announcement to live servers.",
        Type = "String",
        Default = "",
        LIVE = true,
        ButtonText = "Send"
    }
}

return {
    LiveConfig = {
        Announcement = function(command, context, value)
            for _, player in ipairs(context.GetPlayers()) do
                context.Notify(player, tostring(value), true)
            end
        end
    }
}`}
                        </CodeBlock>
                    </div>
                </SectionCard>

                <SectionCard
                    id="module-api-discord"
                    eyebrow="Discord"
                    title="Send validated bot messages"
                    description="SendBotMessage routes through Ro-Link so the server API key is checked and channel IDs are validated against the Discord server attached to that Roblox server."
                >
                    <div className="grid grid-cols-1 gap-6 *:min-w-0 xl:grid-cols-2">
                        <CodeBlock label="SendBotMessage signature">
                            {`local ok, result = context.SendBotMessage(
    "channel", -- "channel", "serverowner", "user", "dm", or "member"
    nil,       -- Discord user ID or { discordId = "..." } for user/dm/member targets
    "123456789012345678", -- channel ID for channel target
    {
        PlainText = "Plain text is optional when Embed exists",
        Embed = {
            Title = "Optional embed title",
            Content = "Optional embed body",
            media = "https://example.com/image.png",
            Footer = "Footer text",
            icon = "https://example.com/icon.png",
            Color = 0x38bdf8
        }
    }
)`}
                        </CodeBlock>
                        <div className="space-y-4">
                            <DataTable
                                headers={['Target', 'Behavior', 'Validation']}
                                rows={[
                                    ['channel', 'Sends to channelId.', 'Channel must belong to the current Discord server and be sendable by the bot.'],
                                    ['serverowner', 'DMs the Discord server owner.', 'Owner is resolved from Discord for the current server.'],
                                    ['user, dm, member', 'DMs the provided Discord user.', 'User must be a member of the current Discord server.'],
                                ]}
                            />
                            <Callout title="Embed is optional" tone="info">
                                Content can include <InlineCode>PlainText</InlineCode>, <InlineCode>Embed</InlineCode>, or both. The runtime also accepts <InlineCode>Footer</InlineCode> or the misspelled <InlineCode>Footor</InlineCode> for compatibility.
                            </Callout>
                        </div>
                    </div>
                </SectionCard>

                <SectionCard
                    id="module-api-user-data"
                    eyebrow="Users"
                    title="Read linked user data"
                    description="GetUserData resolves a Roblox player, username, UserId, or identity table through Ro-Link and returns the linked Discord user/member and server role rank when available."
                >
                    <CodeBlock label="GetUserData">
                        {`local ok, data = context.GetUserData(player)

if ok then
    context.Log("Roblox user", data.user.robloxUsername, data.user.robloxId)

    if data.linked and data.discordUser then
        context.Log("Discord user", data.discordUser.username, data.discordUser.id)
    end

    if data.serverRank then
        context.Log("Highest role", data.serverRank.highestRole and data.serverRank.highestRole.name or "none")
        context.Log("Role position", data.serverRank.highestPosition)
    end
end`}
                    </CodeBlock>
                </SectionCard>

                <SectionCard
                    id="module-api-lifecycle"
                    eyebrow="Hooks"
                    title="React when admins open the panel or command bar"
                    description="Lifecycle hooks let a module run code when the in-game UI is opened, which is useful for refreshing module state, showing contextual UI, or sending audit messages."
                >
                    <CodeBlock label="Lifecycle hooks">
                        {`return {
    Init = function(context)
        context.OnAdminPanelOpened(function(player, payload, hookContext)
            context.Log(player.Name .. " opened the admin panel")
        end)

        context.OnCommandBarOpened(function(player, payload, hookContext)
            context.Notify(player, "Command bar opened", true)
        end)
    end
}`}
                    </CodeBlock>
                </SectionCard>

                <SectionCard
                    id="module-api-ui"
                    eyebrow="UI"
                    title="Create player UI from a module"
                    description="CreateUI can target a Player instance, username, UserId, all/server/everyone, or a list of targets. Use the UI interaction bridge when created controls need to send button or textbox events back to module code."
                >
                    <div className="grid grid-cols-1 gap-6 *:min-w-0 xl:grid-cols-2">
                        <CodeBlock label="CreateUI with interaction">
                            {`context.CreateUI(player, function(ui)
        local frame = ui.Create("Frame", {
            Size = UDim2.new(0, 320, 0, 120),
            BackgroundColor3 = Color3.fromRGB(15, 23, 42)
        })

        ui.Create("TextLabel", {
            Size = UDim2.fromScale(1, 1),
            BackgroundTransparency = 1,
            Text = "Hello from a module",
            TextColor3 = Color3.fromRGB(255, 255, 255)
        }, frame)

        local button = ui.Create("TextButton", {
            Position = UDim2.new(0, 20, 1, -48),
            Size = UDim2.new(0, 160, 0, 36),
            Text = "Send ping"
        }, frame)

        _G.RoLinkModuleUI.Bind(button, function(clickingPlayer, payload)
            context.Notify(clickingPlayer, "Clicked " .. payload.Name, true)
        end, {
            Module = context.Module,
            Events = { "Activated" }
        })

        return frame
end)`}
                        </CodeBlock>
                        <CodeBlock label="CreateUI from tree">
                            {`context.CreateUI("all", {
    ClassName = "ScreenGui",
    Properties = { Name = "ModuleNotice", ResetOnSpawn = false },
    Children = {
        {
            ClassName = "TextLabel",
            Properties = {
                Size = UDim2.new(0, 260, 0, 48),
                Text = "Server module loaded"
            }
        }
    }
})`}
                        </CodeBlock>
                    </div>
                </SectionCard>

                <SectionCard
                    id="module-api-example"
                    eyebrow="Example"
                    title="Complete module example"
                    description="This example registers one command, announces lifecycle activity, reads server channels, and sends a Discord message only to channels that belong to the current server."
                >
                    <CodeBlock label="Marketplace module example">
                        {`return {
    Init = function(context, settings)
        context.OnAdminPanelOpened(function(player)
            context.Notify(player, "Marketplace module ready", true)
        end)

        context.OnCommandBarOpened(function(player)
            context.Log("Command bar opened by", player.Name)
        end)
    end,

    Commands = {
        announce = function(command, context, args)
            local ok, channels = context.GetDiscordChannels()
            if not ok or #channels == 0 then
                return false, "No sendable Discord channels are available."
            end

            local channelId = args.channelId or channels[1].id
            return context.SendBotMessage("channel", nil, channelId, {
                PlainText = args.message or "Announcement from Roblox",
                Embed = {
                    Title = "Ro-Link Module",
                    Content = "This was sent by a marketplace add-on.",
                    Footer = "Server validated"
                }
            })
        end
    }
}`}
                    </CodeBlock>
                </SectionCard>
            </div>
        ),
    },
    {
        id: 'dashboard-widgets',
        category: 'Developer',
        eyebrow: 'Marketplace modules',
        title: 'Dashboard widgets',
        summary: 'Add a widget to your module so communities can display game logs, shift data or custom events on their homepages and staff pages.',
        icon: Icons.Terminal,
        stats: [
            { label: 'Location', value: 'Server entrypoint' },
            { label: 'Widgets per module', value: 'Up to 20' },
            { label: 'Columns per widget', value: '1–10' },
        ],
        toc: [
            { id: 'declare', title: 'Declare a widget' },
            { id: 'events', title: 'Send custom events' },
            { id: 'publish', title: 'Publish and test' },
        ],
        content: (
            <div className="space-y-6">
                <SectionCard id="declare" eyebrow="Module source" title="Declare a widget"
                    description="Add one Luau comment per widget in the server entrypoint. Keep each JSON declaration on one line. Ro-Link validates the declaration and renders the widget using the community’s dashboard theme.">
                    <CodeBlock label="Shift leaderboard">{'-- @rolink-widget {"id":"shift-time","title":"Staff time (seconds)","source":"leaderboard","display":"bars","columns":[{"field":"username","label":"Staff"},{"field":"seconds","label":"Seconds"}]}'}</CodeBlock>
                    <DataTable headers={['Field', 'How to use it']} rows={[
                        ['id', 'Choose a unique, stable ID within your module. Use 1–80 letters, digits, hyphens or underscores. Changing it breaks saved page references.'],
                        ['title and description', 'Provide a title up to 100 characters. The optional marketplace description allows 300 characters.'],
                        ['source', 'Choose servers, players, runtime, commands, reports, history, leaderboard, activity, active or personal.'],
                        ['columns', 'Each entry pairs a source field with a visible label. Include at least one column even for a count.'],
                        ['display', 'table shows selected columns. bars uses the first column for labels and the last for values. sum totals the first column. count counts matching rows.'],
                        ['filter', 'Optionally match a substring in each row. Use up to 120 characters.'],
                        ['event', 'Optional for runtime only. Use the same character rules as id and match the event name in your server log.'],
                    ]} />
                </SectionCard>
                <SectionCard id="events" eyebrow="Runtime logs" title="Send custom events"
                    description="Enable server runtime logging. Place the declaration in the entrypoint and emit a JSON object when the event happens. This example displays one row per shop sale.">
                    <CodeBlock label="Server Luau">{`-- @rolink-widget {"id":"sales","title":"Shop sales","source":"runtime","event":"store-sales","display":"table","columns":[{"field":"product","label":"Product"},{"field":"amount","label":"Coins"}]}
local HttpService = game:GetService("HttpService")
print("[widget:store-sales] " .. HttpService:JSONEncode({product = "Helmet", amount = 15}))`}</CodeBlock>
                    <p>Keep the space after the closing bracket. The example produces a row showing Helmet and 15. Ro-Link supplies job_id and created_at from the log. Client messages and malformed JSON are ignored.</p>
                    <p>Widgets read up to 200 recent runtime entries. Any server script can emit the same event name. Use these figures for monitoring only and keep secrets and private player data out of logs.</p>
                </SectionCard>
                <SectionCard id="publish" eyebrow="Custom dashboards" title="Publish and test"
                    description="Submit the module for review. Once published, its marketplace listing shows the widget titles and descriptions. Server owners choose where to display each widget.">
                    <ol className="list-decimal space-y-3 pl-5">
                        <li>Install and enable the module on a server with a custom dashboard. For custom events, run the updated module in Roblox.</li>
                        <li>Open Settings → Dashboard → Page builder. Choose a template or a blank page, then select Add widget and choose your module’s widget.</li>
                        <li>Arrange and resize the widget. Set the default homepage or assign a homepage to a Discord role. The first matching visible page in navigation order wins.</li>
                        <li>Preview the layout and save a draft. Publish when ready, then check the page with a member who has access to the source data. Role preview uses the editor’s data permissions.</li>
                    </ol>
                    <p>If the widget disappears, check publication status, installation, module activation and member permissions. For an empty table, check source field names, filters and recent events. Restore missing modules or remove unavailable widgets before publishing again.</p>
                </SectionCard>
            </div>
        ),
    },
    {
        id: 'troubleshooting',
        category: 'Developer',
        eyebrow: 'Troubleshooting',
        title: 'Troubleshooting',
        summary: 'Use this page when Ro-Link appears connected but actions fail silently, the dashboard is incomplete, or lookups do not return the result you expect.',
        icon: Icons.Activity,
        stats: [
            { label: 'Check first', value: 'Owner scope, runtime, logs' },
            { label: 'Most common issue', value: 'Wrong credential scope' },
            { label: 'Best evidence', value: 'A reproducible live test' },
        ],
        toc: [
            { id: 'troubleshooting-command-delivery', title: 'Command delivery issues' },
            { id: 'troubleshooting-permissions', title: 'Permission problems' },
            { id: 'troubleshooting-lookups', title: 'Lookup mismatches' },
            { id: 'troubleshooting-support', title: 'Support packet' },
        ],
        content: (
            <div className="space-y-6">
                <SectionCard
                    id="troubleshooting-command-delivery"
                    eyebrow="Runtime Issues"
                    title="Commands are accepted but nothing happens"
                    description="A 200 response from Ro-Link means the gateway accepted your request. It does not prove a live server was running the correct plugin-installed bridge or that Roblox accepted delivery."
                >
                    <Checklist
                        items={[
                            'Confirm at least one live server for the target experience is actually online.',
                            'Make sure the live server was started after the most recent installer-plugin change and publish.',
                            'Re-check the Place ID and Universe ID stored in server configuration.',
                            'Inspect logs to verify the command was issued against the expected server or target.',
                            'If all config looks correct, rotate back to the Open Cloud key owner scope and verify permissions again.',
                        ]}
                    />
                </SectionCard>

                <SectionCard
                    id="troubleshooting-permissions"
                    eyebrow="Authorization"
                    title="Permission and access problems"
                    description="Permission issues show up in two places: Roblox credentials and dashboard-level access. Solve them independently so you do not chase the wrong layer."
                >
                    <div className="grid gap-4 xl:grid-cols-2">
                        <Card className="rounded-xl border border-border bg-background p-5">
                            <h3 className="text-lg font-semibold text-foreground">Roblox-side symptoms</h3>
                            <ul className="mt-4 space-y-3 text-sm leading-7 text-muted-foreground">
                                <li>PermissionDenied when calling Roblox services.</li>
                                <li>Command requests accepted by Ro-Link but never reaching the runtime.</li>
                                <li>New credentials working in one experience but not the group-owned target experience.</li>
                            </ul>
                        </Card>
                        <Card className="rounded-xl border border-border bg-background p-5">
                            <h3 className="text-lg font-semibold text-foreground">Dashboard-side symptoms</h3>
                            <ul className="mt-4 space-y-3 text-sm leading-7 text-muted-foreground">
                                <li>Selected tabs are missing for a staff member.</li>
                                <li>The wrong Discord account is signed into the dashboard.</li>
                                <li>A user can open the server record but cannot publish updates or run protected actions.</li>
                            </ul>
                        </Card>
                    </div>
                </SectionCard>

                <SectionCard
                    id="troubleshooting-lookups"
                    eyebrow="Identity Resolution"
                    title="Lookups return nothing or the wrong account"
                    description="Identity lookup failures usually come from wrong identifiers or missing verification state, not from the command pipeline."
                >
                    <Checklist
                        items={[
                            'Double-check whether you used a Discord ID, Roblox user ID, or Roblox username and that it matches the expected parameter.',
                            'If you are testing verified account mapping, confirm the user has actually completed the relevant verification flow.',
                            'Use exact usernames when calling /user or /lookup by Roblox username.',
                            'Keep in mind that old cached assumptions are not a substitute for checking the current linked account record.',
                        ]}
                    />
                </SectionCard>

                <SectionCard
                    id="troubleshooting-support"
                    eyebrow="Escalation"
                    title="Build a support packet before escalating"
                    description="A short, complete support packet saves more time than a vague bug report. Gather the minimum evidence below whenever you need a second set of eyes."
                >
                    <Checklist
                        items={[
                            'The exact Discord server and Roblox experience affected.',
                            'The command or lookup you attempted, including target username or IDs.',
                            'Whether a live server was online at the time of the test.',
                            'Any relevant dashboard log entry, error code, or API response body.',
                            'Whether the key is personal-owner or group-owner scoped.',
                            'The last version you published or expected users to be on.',
                        ]}
                    />
                </SectionCard>
            </div>
        ),
    },
];

const welcome: DocPage = {
    id: 'welcome',
    category: 'Platform',
    title: 'Welcome to Ro-Link',
    eyebrow: 'Documentation',
    summary: 'Connect your Roblox experience to Discord, give staff the right permissions, and run your first moderation command.',
    icon: Home,
    stats: [],
    toc: [
        { id: 'intro', title: 'Welcome' },
        { id: 'paths', title: 'Choose your path' },
        { id: 'guides', title: 'All guides' },
    ],
    content: null,
};

const docsPages = [welcome, ...guides];

function Welcome() {
    return (
        <>
            <section id="intro" className="border-b border-border py-10 md:py-16">
                <p className="mb-4 text-sm font-medium text-muted-foreground">{welcome.title}</p>
                <h1 className="text-4xl font-semibold leading-[1.05] tracking-tight sm:text-5xl xl:text-6xl">
                    Link Discord<br />to Roblox.
                </h1>
                <p className="mt-5 max-w-xl text-pretty text-base leading-7 text-muted-foreground">{welcome.summary}</p>
                <div className="mt-7 flex flex-wrap gap-3">
                    <Button asChild><a href="#getting-started">Get started <ArrowRight className="size-4" /></a></Button>
                    <Button asChild variant="outline"><a href="#public-api"><BookOpen className="size-4" />API reference</a></Button>
                </div>
            </section>
            <section id="paths" className="scroll-mt-6 pt-10">
                <h2 className="mb-5 text-2xl font-semibold tracking-tight">Choose your path</h2>
                <div className="grid gap-4 sm:grid-cols-2">
                    <Card className="flex flex-col">
                        <CardHeader className="grow gap-3">
                            <CardTitle className="leading-snug">Manage a server</CardTitle>
                            <CardDescription className="leading-6">Connect a Roblox experience, assign Discord roles, and check live servers in the dashboard.</CardDescription>
                        </CardHeader>
                        <CardContent>
                            <Button asChild variant="link" className="h-auto p-0"><a href="#dashboard-operations">Dashboard guide <ArrowRight className="size-4" /></a></Button>
                        </CardContent>
                    </Card>
                    <Card className="flex flex-col">
                        <CardHeader className="grow gap-3">
                            <CardTitle className="leading-snug">Build an integration</CardTitle>
                            <CardDescription className="leading-6">Use the public API to send commands from your tools or build a custom dashboard module.</CardDescription>
                        </CardHeader>
                        <CardContent>
                            <Button asChild variant="link" className="h-auto p-0"><a href="#module-developer-api">Module developer API <ArrowRight className="size-4" /></a></Button>
                        </CardContent>
                    </Card>
                </div>
            </section>
            <section id="guides" className="scroll-mt-6 pt-10">
                <h2 className="mb-5 text-2xl font-semibold tracking-tight">All guides</h2>
                <div className="divide-y divide-border border-y border-border">
                    {guides.map(({ id, title, icon: Icon }) => (
                        <Button key={id} asChild variant="ghost" className="h-auto w-full justify-start gap-3 py-4">
                            <a href={`#${id}`}><Icon className="size-4 text-muted-foreground" />{title}<ChevronRight className="ml-auto size-4" /></a>
                        </Button>
                    ))}
                </div>
            </section>
        </>
    );
}

const categoryOrder: DocCategory[] = ['Platform', 'Operations', 'Configuration', 'Developer'];

export default function DocsClientPage() {
    const [activePageId, setActivePageId] = useState(docsPages[0].id);
    const [activeSectionId, setActiveSectionId] = useState<string | null>(docsPages[0].toc[0]?.id ?? null);
    const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
    const [pendingSectionId, setPendingSectionId] = useState<string | null>(null);
    const [copiedPageLink, setCopiedPageLink] = useState(false);
    const [searchOpen, setSearchOpen] = useState(false);
    const [searchQuery, setSearchQuery] = useState('');
    const searchInputRef = useRef<HTMLInputElement>(null);
    const searchReturnFocusRef = useRef<HTMLElement | null>(null);
    const mainContentRef = useRef<HTMLElement>(null);

    const activePage = docsPages.find((page) => page.id === activePageId) || docsPages[0];
    const ActivePageIcon = activePage.icon;
    const activePageIndex = docsPages.findIndex((page) => page.id === activePage.id);
    const previousPage = activePageIndex > 0 ? docsPages[activePageIndex - 1] : null;
    const nextPage = activePageIndex >= 0 && activePageIndex < docsPages.length - 1 ? docsPages[activePageIndex + 1] : null;
    const pagerPages = [previousPage, nextPage].filter((page): page is DocPage => Boolean(page));
    const searchEntries = useMemo(() => buildSearchEntries(docsPages), []);
    const searchResults = useMemo(() => {
        const query = normalizeSearchText(searchQuery);
        if (!query) return searchEntries.slice(0, 8).map((entry) => ({ ...entry, score: 0 }));

        const queryParts = query.split(' ').filter(Boolean);
        return searchEntries
            .map((entry) => ({ ...entry, score: scoreSearchEntry(entry, query, queryParts) }))
            .filter((entry) => entry.score > 0)
            .sort((a, b) => b.score - a.score || a.title.localeCompare(b.title))
            .slice(0, 8);
    }, [searchEntries, searchQuery]);

    useEffect(() => {
        function syncFromHash() {
            const rawHash = window.location.hash.replace(/^#/, '').trim();

            const [pageId, sectionId] = (rawHash || welcome.id).split('/');
            const matchingPage = docsPages.find((page) => page.id === pageId);
            if (!matchingPage) return;

            if (!sectionId) mainContentRef.current?.scrollTo(0, 0);
            setActivePageId(matchingPage.id);
            setActiveSectionId(sectionId || matchingPage.toc[0]?.id || null);
            setPendingSectionId(sectionId || null);
        }

        syncFromHash();
        window.addEventListener('hashchange', syncFromHash);
        return () => window.removeEventListener('hashchange', syncFromHash);
    }, []);

    useEffect(() => {
        function handleSearchShortcut(event: KeyboardEvent) {
            if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
                event.preventDefault();
                setSearchOpen(true);
            }

            if (event.key === 'Escape') {
                setMobileMenuOpen(false);
                setSearchOpen(false);
            }
        }

        window.addEventListener('keydown', handleSearchShortcut);
        return () => window.removeEventListener('keydown', handleSearchShortcut);
    }, []);

    useEffect(() => {
        if (!searchOpen) return;

        const timeout = window.setTimeout(() => searchInputRef.current?.focus(), 0);
        return () => window.clearTimeout(timeout);
    }, [searchOpen]);

    useEffect(() => {
        if (!pendingSectionId) return;

        const timeout = window.setTimeout(() => {
            document.getElementById(pendingSectionId)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
            setPendingSectionId(null);
        }, 60);

        return () => window.clearTimeout(timeout);
    }, [activePageId, pendingSectionId]);

    function openPage(pageId: string, sectionId?: string | null) {
        setMobileMenuOpen(false);
        const hash = sectionId ? `#${pageId}/${sectionId}` : `#${pageId}`;
        if (location.hash !== hash) {
            location.hash = hash;
        } else if (sectionId) {
            setPendingSectionId(sectionId);
        } else {
            mainContentRef.current?.scrollTo(0, 0);
        }
    }

    function openSearchResult(result: DocSearchResult) {
        setSearchOpen(false);
        setSearchQuery('');
        openPage(result.pageId, result.sectionId);
    }

    function trackSection() {
        const main = mainContentRef.current;
        if (!main) return;
        const top = main.getBoundingClientRect().top + 100;
        let current = activePage.toc[0];
        for (const item of activePage.toc) {
            const node = document.getElementById(item.id);
            if (node && node.getBoundingClientRect().top <= top) current = item;
        }
        if (main.scrollTop > 0 && main.scrollTop + main.clientHeight >= main.scrollHeight - 1) {
            current = activePage.toc[activePage.toc.length - 1];
        }
        setActiveSectionId(current.id);
    }

    function copyCurrentPageLink() {
        const currentUrl = new URL(window.location.href);
        currentUrl.hash = activeSectionId ? `${activePageId}/${activeSectionId}` : activePageId;
        navigator.clipboard.writeText(currentUrl.toString());
        setCopiedPageLink(true);
        window.setTimeout(() => setCopiedPageLink(false), 1500);
    }

    const navigation = (
        <nav className="space-y-6" aria-label="Documentation pages">
            <NavButton active={activePage === welcome} icon={Home} onClick={() => openPage(welcome.id)}>
                {welcome.title}
            </NavButton>
            {categoryOrder.map(category => (
                <div key={category} className="space-y-1">
                    <p className="mb-2 px-3 text-xs font-medium text-muted-foreground">{category}</p>
                    {guides.filter(guide => guide.category === category).map(guide => (
                        <NavButton key={guide.id} active={activePage === guide} icon={guide.icon} onClick={() => openPage(guide.id)}>
                            {guide.title}
                        </NavButton>
                    ))}
                </div>
            ))}
        </nav>
    );

    return (
        <div className="flex h-dvh flex-col bg-background text-foreground">
            <header className="border-b border-border">
                <div className="mx-auto flex h-14 max-w-[1536px] items-center gap-2 px-4 sm:gap-4 sm:px-6">
                    <div className="mr-auto flex items-center gap-3 text-sm md:mr-0 lg:w-56">
                        <Link href="/" className="flex items-center gap-2 font-semibold">
                            <Image src="/Media/Ro-LinkIcon.png" alt="" width={28} height={28} className="size-7 object-contain" />
                            Ro-Link
                        </Link>
                        <span className="border-l border-border pl-3 text-muted-foreground">Docs</span>
                    </div>
                    <Button variant="outline" type="button" aria-label="Search documentation" onClick={() => setSearchOpen(true)}
                        className="size-8 px-0 text-muted-foreground md:h-9 md:max-w-md md:flex-1 md:justify-start md:px-3">
                        <Search className="size-4" />
                        <span className="hidden md:inline">Search documentation</span>
                        <kbd className="ml-auto hidden text-xs md:inline">Ctrl K</kbd>
                    </Button>
                    <div className="flex items-center gap-1 md:ml-auto">
                        <Button asChild variant="ghost" size="sm" className="hidden sm:inline-flex"><Link href="/report">Report</Link></Button>
                        <Button asChild variant="ghost" size="sm" className="hidden sm:inline-flex"><Link href="/dashboard">Dashboard <ExternalLink className="size-3.5" /></Link></Button>
                        <ThemeToggle />
                        <Button type="button" variant="outline" size="icon" className="size-8 lg:hidden"
                            aria-label="Open documentation navigation" onClick={() => setMobileMenuOpen(true)}>
                            <Menu className="size-4" />
                        </Button>
                    </div>
                </div>
            </header>

            <Dialog open={mobileMenuOpen} onOpenChange={setMobileMenuOpen}>
                <DialogContent className="max-h-[90dvh] max-w-sm overflow-y-auto p-4">
                    <div className="mb-4 flex items-center justify-between">
                        <DialogTitle>Documentation</DialogTitle>
                        <Button type="button" variant="ghost" size="icon" aria-label="Close navigation" onClick={() => setMobileMenuOpen(false)}><X className="size-4" /></Button>
                    </div>
                    <DialogDescription className="sr-only">Choose a guide to read.</DialogDescription>
                    {navigation}
                    <div className="mt-4 flex border-t border-border pt-3">
                        <Button asChild variant="ghost" size="sm"><Link href="/report">Report</Link></Button>
                        <Button asChild variant="ghost" size="sm"><Link href="/dashboard">Dashboard</Link></Button>
                    </div>
                </DialogContent>
            </Dialog>

            {searchOpen && (
                <Dialog open={searchOpen} onOpenChange={setSearchOpen}>
                    <DialogContent className="max-w-2xl overflow-hidden p-0" onOpenAutoFocus={event => { event.preventDefault(); searchReturnFocusRef.current = document.activeElement as HTMLElement; searchInputRef.current?.focus(); }} onCloseAutoFocus={event => { event.preventDefault(); searchReturnFocusRef.current?.focus(); }}>
                        <DialogTitle className="sr-only">Search documentation</DialogTitle><DialogDescription className="sr-only">Find a guide, command, or setup step.</DialogDescription>
                        <div className="flex items-center gap-3 border-b border-border px-4 py-3">
                            <Icons.Search className="h-5 w-5 shrink-0 text-muted-foreground" />
                            <Input
                                ref={searchInputRef}
                                value={searchQuery}
                                onChange={(event) => setSearchQuery(event.target.value)}
                                onKeyDown={(event) => {
                                    if (event.key === 'Enter' && searchResults[0]) {
                                        event.preventDefault();
                                        openSearchResult(searchResults[0]);
                                    }
                                }}
                                aria-label="Search documentation"
                                placeholder="Search docs..."
                                className="h-11 min-w-0 flex-1 bg-transparent text-base text-foreground outline-none placeholder:text-muted-foreground"
                            />
                            <Button variant="ghost"
                                type="button"
                                onClick={() => setSearchOpen(false)}
                                className="border px-2 py-1 font-mono text-[11px] text-muted-foreground transition-colors"
                            >
                                Esc
                            </Button>
                        </div>

                        <div className="max-h-[min(520px,65vh)] overflow-y-auto p-2">
                            {searchResults.length > 0 ? (
                                <div className="space-y-1">
                                    {searchResults.map((result) => (
                                        <Button variant="ghost"
                                            key={result.key}
                                            type="button"
                                            onClick={() => openSearchResult(result)}
                                            className="group flex w-full items-start gap-3 px-4 py-3 text-left transition-colors h-auto whitespace-normal"
                                        >
                                            <div className="mt-0.5 rounded-lg border border-border bg-muted p-2 text-foreground">
                                                <Icons.Book className="h-4 w-4" />
                                            </div>
                                            <div className="min-w-0 flex-1">
                                                <p className="truncate text-sm font-semibold text-foreground group-hover:text-foreground">{result.title}</p>
                                                <p className="mt-1 truncate text-xs font-medium text-muted-foreground">
                                                    {result.sectionId ? `${result.subtitle} / Section` : result.subtitle}
                                                </p>
                                            </div>
                                            <Icons.ChevronRight className="mt-2 h-4 w-4 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-foreground" />
                                        </Button>
                                    ))}
                                </div>
                            ) : (
                                <div className="px-4 py-10 text-center">
                                    <p className="text-sm font-semibold text-foreground">No results found</p>
                                    <p className="mt-2 text-sm text-muted-foreground">Try a page name, setup step, API route, or command.</p>
                                </div>
                            )}
                        </div>
                    </DialogContent>
                </Dialog>
            )}

            <div className="mx-auto flex min-h-0 w-full max-w-[1536px] flex-1">
                <aside className="hidden w-64 shrink-0 overflow-y-auto border-r border-border px-4 py-7 lg:block">
                    {navigation}
                </aside>
                <main ref={mainContentRef} onScroll={trackSection} className="min-w-0 flex-1 overflow-y-auto overscroll-contain">
                    <div className="mx-auto max-w-5xl px-5 pt-6 pb-16 [overflow-wrap:anywhere] sm:px-10 xl:px-14">
                        <div className="flex items-center gap-2 text-xs text-muted-foreground">
                            <Button type="button" variant="link" size="sm" className="px-0" onClick={() => openPage(welcome.id)}>Ro-Link</Button>
                            <ChevronRight className="size-3" />
                            {activePage === welcome ? 'Documentation' : activePage.category}
                            <Button variant="ghost" size="sm" type="button" onClick={copyCurrentPageLink} className="ml-auto">
                                {copiedPageLink ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
                                {copiedPageLink ? 'Copied' : 'Copy link'}
                            </Button>
                        </div>
                        {activePage === welcome ? <Welcome /> : (
                            <>
                                <div className="border-b border-border py-9">
                                    <div className="flex items-center gap-3">
                                        <ActivePageIcon className="size-8 shrink-0 text-blue-600 dark:text-blue-400" />
                                        <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">{activePage.title}</h1>
                                    </div>
                                    <p className="mt-5 text-base leading-7 text-muted-foreground">{activePage.summary}</p>
                                    <div className="mt-6 grid gap-3 sm:grid-cols-3">
                                        {activePage.stats.map(stat => <PageStat key={stat.label} {...stat} />)}
                                    </div>
                                </div>
                                <article className="pt-10">{activePage.content}</article>
                                <footer className="mt-12 border-t border-border pt-6">
                                    <div className="flex flex-wrap justify-between gap-3">
                                        {pagerPages.map(page => (
                                            <Button key={page.id} type="button" variant="outline" onClick={() => openPage(page.id)}>
                                                {page === previousPage && <ChevronRight className="size-4 rotate-180" />}
                                                {page.title}
                                                {page === nextPage && <ChevronRight className="size-4" />}
                                            </Button>
                                        ))}
                                    </div>
                                    <p className="mt-6 text-xs text-muted-foreground">Last updated August 25, 2026</p>
                                </footer>
                            </>
                        )}
                    </div>
                </main>
                <aside className="hidden w-56 shrink-0 overflow-y-auto border-l border-border px-5 py-8 min-[1140px]:block">
                    <p className="mb-4 text-sm font-medium">On this page</p>
                    <nav aria-label="On this page">
                        {activePage.toc.map(item => (
                            <Button key={item.id} variant="ghost" size="sm" type="button"
                                aria-current={activeSectionId === item.id ? 'location' : undefined}
                                onClick={() => openPage(activePage.id, item.id)}
                                className={cn('h-auto w-full justify-start rounded-none border-l py-2 text-left leading-5 whitespace-normal',
                                    activeSectionId === item.id ? 'border-foreground text-foreground' : 'border-border text-muted-foreground')}>
                                {item.title}
                            </Button>
                        ))}
                    </nav>
                </aside>
            </div>
        </div>
    );
}
