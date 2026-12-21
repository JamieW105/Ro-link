'use client';

import { getDiscordGuildIconProxyUrl, getDiscordMediaProxyUrl } from '@/lib/discordMedia';
import { DashboardChrome } from '@/components/dashboard/DashboardChrome';

import { Status } from '@/components/ui/status';
import { BrandPreferences } from './BrandPreferences';
import { Published, usePublished } from './pages/Published';
import { ThemeToggle } from './ThemeToggle';
import { Card, CardContent, CardDescription, CardHeader } from '@/components/ui/card';
import { PageIcon } from './PageIcon';
import { Button } from '@/components/ui/button';


import { FileText as LucideFileText, Home as LucideHome, LayoutDashboard as LucideLayoutDashboard, Package as LucidePackage, Rss as LucideRss, Settings as LucideSettings, ShieldCheck as LucideShieldCheck, TriangleAlert as LucideTriangleAlert, UserCheck as LucideUserCheck } from 'lucide-react';

import { useParams, usePathname } from "next/navigation";
import { useState, useEffect, type CSSProperties } from "react";
import { dashboardAccent } from './CustomSignIn';
import {
    DEFAULT_CUSTOM_DASHBOARD_LAYOUT,
    DEFAULT_CUSTOM_DASHBOARD_THEME,
    getCustomDashboardTheme, dashboardUrl,
    type CustomDashboardLayout,
    type CustomDashboardMetadata,
    type CustomDashboardTheme,
} from "@/lib/customDashboardSettings";
import { signIn, useSession } from "next-auth/react";
import { PermissionsProvider } from "@/context/PermissionsContext";

interface DashboardPermissions {
    can_access_dashboard: boolean;
    can_access_live_panel: boolean;
    can_kick: boolean;
    can_ban: boolean;
    can_timeout: boolean;
    can_mute: boolean;
    can_lookup: boolean;
    can_manage_reports: boolean;
    can_view_logs: boolean;
    can_view_runtime_logs: boolean;
    can_manage_staff_notes: boolean;
    can_view_staff_shifts: boolean;
    can_manage_staff_shifts: boolean;
    can_manage_settings: boolean;
    allowed_misc_cmds: string[];
    is_admin: boolean;
}

type DashboardAccessError = 'denied' | 'reauthenticate' | 'unavailable' | null;

function isDashboardPermissions(value: unknown): value is DashboardPermissions {
    if (!value || typeof value !== 'object') return false;

    const permissions = value as Partial<DashboardPermissions>;
    return typeof permissions.is_admin === 'boolean'
        && typeof permissions.can_access_dashboard === 'boolean'
        && typeof permissions.can_access_live_panel === 'boolean';
}

function canAccessDashboardRoute(perms: DashboardPermissions, pathname: string) {
    if (pathname.includes('/pages/')) return perms.is_admin || perms.can_access_dashboard;
    if (pathname.includes('/staff-shifts/settings')) return perms.is_admin || perms.can_manage_staff_shifts;
    if (pathname.includes('/staff-shifts')) return perms.is_admin || perms.can_view_staff_shifts || perms.can_manage_staff_shifts;
    const livePanelRoute = pathname.endsWith('/live-panel') && !pathname.includes('/pages/');
    const profileRoute = pathname.includes('/players/');

    if (livePanelRoute) {
        return perms.is_admin || perms.can_access_live_panel;
    }

    if (profileRoute) {
        return perms.is_admin || perms.can_access_dashboard || perms.can_access_live_panel;
    }

    return perms.is_admin || perms.can_access_dashboard;
}

interface CustomDashboardInfo {
    id?: string;
    name: string;
    icon?: string | null;
    subdomain?: string;
    hostname?: string;
    layout?: CustomDashboardLayout;
    theme?: CustomDashboardTheme;
    metadata?: CustomDashboardMetadata;
}

type CustomDashboardPreview = {
    layout?: CustomDashboardLayout;
    theme?: CustomDashboardTheme;
    metadata?: CustomDashboardMetadata;
};

// Dashboard navigation icons.

const HomeIcon = () => (
    <LucideHome width="18" height="18" />
);

const VerificationIcon = () => (
    <LucideShieldCheck width="18" height="18" />
);

const ModulesIcon = () => (
    <LucidePackage width="18" height="18" />
);

const ScrollIcon = () => (
    <LucideFileText width="18" height="18" />
);

const OverviewIcon = () => (
    <LucideSettings width="18" height="18" strokeWidth="2" />
);

const RolesIcon = () => (
    <LucideUserCheck width="18" height="18" />
);

const CommandsIcon = () => (
    <LucideRss width="18" height="18" />
);

const SettingsReportsIcon = () => (
    <LucideTriangleAlert width="18" height="18" />
);

const DashboardIcon = () => (
    <LucideLayoutDashboard width="18" height="18" />
);

export default function ServerLayout({ children }: { children: React.ReactNode }) {
    const { id } = useParams();
    const pathname = usePathname();
    const { data: session, status } = useSession();
    const [userPermissions, setUserPermissions] = useState<DashboardPermissions | null>(null);
    const [loading, setLoading] = useState(true);
    const [accessError, setAccessError] = useState<DashboardAccessError>(null);
    const [isCustomDashboardHost, setIsCustomDashboardHost] = useState(false);
    const [loadedServer, setLoadedServer] = useState('');
    const [customDashboardInfo, setCustomDashboardInfo] = useState<CustomDashboardInfo | null>(null);
    const [customDashboardPreview, setCustomDashboardPreview] = useState<CustomDashboardPreview | null>(null);
    const [hasCustomDashboardSetup, setHasCustomDashboardSetup] = useState(false);
    const [apiLatencyMs, setApiLatencyMs] = useState<number | null>(null);
    const [apiLatencyState, setApiLatencyState] = useState<'measuring' | 'ready' | 'error'>('measuring');

    function signInFromCustomDashboard() {
        window.location.href = `/api/auth/custom-dashboard?callbackUrl=${encodeURIComponent(window.location.href)}`;
    }
    useEffect(() => {
        if (!session || !id) return;

        let cancelled = false;

        async function checkAccess() {
            setLoading(true);
            setAccessError(null);
            try {
                const permsRes = await fetch(`/api/user/permissions?serverId=${encodeURIComponent(String(id))}`, {
                    cache: 'no-store',
                });
                const payload: unknown = await permsRes.json().catch(() => null);

                if (!permsRes.ok || !isDashboardPermissions(payload)) {
                    const nextError: DashboardAccessError = permsRes.status === 401
                        ? 'reauthenticate'
                        : permsRes.status === 403
                            ? 'denied'
                            : 'unavailable';
                    if (!cancelled) {
                        setAccessError(nextError);
                        setUserPermissions(null);
                    }
                    return;
                }

                if (!cancelled) {
                    setUserPermissions(payload);
                }
            } catch (err) {
                console.error("[Guard] Error checking access:", err);
                if (!cancelled) {
                    setAccessError('unavailable');
                    setUserPermissions(null);
                }
            } finally {
                if (!cancelled) {
                    setLoading(false);
                }
            }
        }

        checkAccess();

        return () => {
            cancelled = true;
        };
    }, [session, id]);

    useEffect(() => {
        if (!id) return;

        let cancelled = false;

        async function loadCustomDashboardContext() {
            try {
                const response = await fetch(`/api/custom-dashboard/resolve?hostname=${encodeURIComponent(window.location.hostname)}`, {
                    cache: 'no-store',
                });

                if (response.ok && !cancelled) {
                    const data = await response.json() as { found?: boolean; serverId?: string };
                    setIsCustomDashboardHost(Boolean(data.found && data.serverId === String(id)));
                }
            } catch {
                if (!cancelled) {
                    setIsCustomDashboardHost(false);
                }
            }

            try {
                const infoResponse = await fetch(`/api/custom-dashboard/${encodeURIComponent(String(id))}`, {
                    cache: 'no-store',
                });

                if(cancelled)return;
                if(!infoResponse.ok){setCustomDashboardInfo(null);return}

                const info = await infoResponse.json() as CustomDashboardInfo;
                setCustomDashboardInfo(info);
                if (info.subdomain || info.hostname) {
                    setHasCustomDashboardSetup(true);
                }
            } catch {
                if (!cancelled) {
                    setCustomDashboardInfo(null);
                }
            } finally { if(!cancelled)setLoadedServer(String(id)); }
        }

        loadCustomDashboardContext();

        return () => {
            cancelled = true;
        };
    }, [id]);

    useEffect(() => {
        if (!id || !(userPermissions?.is_admin || userPermissions?.can_manage_settings)) {
            setHasCustomDashboardSetup(false);
            return;
        }

        let cancelled = false;

        async function loadCustomDashboardAvailability() {
            try {
                const response = await fetch(`/api/dashboard/custom-dashboard?serverId=${encodeURIComponent(String(id))}`, {
                    cache: 'no-store',
                });

                if (!cancelled) {
                    setHasCustomDashboardSetup(response.ok);
                }
            } catch {
                if (!cancelled) {
                    setHasCustomDashboardSetup(false);
                }
            }
        }

        loadCustomDashboardAvailability();

        return () => {
            cancelled = true;
        };
    }, [id, userPermissions?.is_admin, userPermissions?.can_manage_settings]);

    useEffect(() => {
        function handleCustomDashboardPreview(event: Event) {
            const customEvent = event as CustomEvent<CustomDashboardPreview | null>;
            setCustomDashboardPreview(customEvent.detail || null);
        }

        function handleCustomDashboardSaved(event: Event) {
            const customEvent = event as CustomEvent<CustomDashboardInfo | null>;
            const dashboard = customEvent.detail;
            if (!dashboard || (!dashboard.subdomain && !dashboard.hostname)) return;

            setCustomDashboardInfo((current) => ({
                ...current,
                ...dashboard,
                name: dashboard.metadata?.title || dashboard.name || current?.name || 'Ro-Link',
                icon: dashboard.icon ?? current?.icon ?? null,
            }));
            setHasCustomDashboardSetup(true);
        }

        window.addEventListener('rolink:custom-dashboard-preview', handleCustomDashboardPreview);
        window.addEventListener('rolink:custom-dashboard-saved', handleCustomDashboardSaved);

        return () => {
            window.removeEventListener('rolink:custom-dashboard-preview', handleCustomDashboardPreview);
            window.removeEventListener('rolink:custom-dashboard-saved', handleCustomDashboardSaved);
        };
    }, []);

    useEffect(() => {
        let cancelled = false;
        let inFlight = false;

        async function measureApiLatency() {
            if (cancelled || inFlight) return;

            inFlight = true;
            setApiLatencyState((current) => current === 'ready' ? current : 'measuring');

            const startedAt = performance.now();

            try {
                const response = await fetch(`/api/ping?ts=${Date.now()}`, {
                    cache: 'no-store',
                });

                if (!response.ok) {
                    throw new Error(`Ping failed with ${response.status}`);
                }

                const durationMs = Math.max(1, Math.round(performance.now() - startedAt));
                if (!cancelled) {
                    setApiLatencyMs(durationMs);
                    setApiLatencyState('ready');
                }
            } catch (error) {
                console.error('[Dashboard] Failed to measure API latency:', error);
                if (!cancelled) {
                    setApiLatencyState('error');
                }
            } finally {
                inFlight = false;
            }
        }

        const intervalId = window.setInterval(measureApiLatency, 30000);
        measureApiLatency();

        return () => {
            cancelled = true;
            window.clearInterval(intervalId);
        };
    }, []);

    const root = '/dashboard/' + id;
    const customPath = pathname.startsWith(root + '/pages/');
    const hasPages = !!(userPermissions?.is_admin || userPermissions?.can_access_dashboard)
        && !!(customPath || customDashboardInfo?.subdomain || customDashboardInfo?.hostname);
    const published = usePublished(String(id), hasPages);
    const book = published.payload?.book;
    const current = book?.pages.find(page => customPath ? pathname === root + '/pages/' + page.slug : pathname === root && page.id === book.home);

    if (status === 'loading') return null;

    const signedOut = status === 'unauthenticated';
    if (signedOut || accessError || (userPermissions && !canAccessDashboardRoute(userPermissions, pathname))) {
        const expired = accessError === 'reauthenticate';
        const unavailable = accessError === 'unavailable';
        return <main className="grid min-h-dvh place-items-center bg-background p-6 text-foreground">
            <div className="absolute right-4 top-4"><ThemeToggle /></div>
            <Card className="w-full max-w-md text-center">
                <CardHeader>
                    <h1 className="flex items-center justify-center gap-3 text-xl font-semibold">
                        <PageIcon name="dashboard"/>
                        {signedOut ? 'Sign in required' : expired ? 'Your Discord session has expired.'
                            : unavailable ? 'Dashboard access could not be checked.' : 'Sorry, you do not have access to this dashboard.'}
                    </h1>
                    <CardDescription>
                        {signedOut ? 'Sign in with Discord before accessing this Ro-Link dashboard.'
                            : expired ? 'Sign in again to continue.' : unavailable
                                ? 'Discord or Ro-Link may be temporarily unavailable. Please try again.'
                                : 'If this is a mistake, please contact the server owner.'}
                    </CardDescription>
                </CardHeader>
                {(signedOut || expired || unavailable) && <CardContent>
                    <Button type="button" onClick={() => signedOut ? signInFromCustomDashboard() : expired
                        ? signIn('discord', { callbackUrl: window.location.href }) : window.location.reload()}>
                        {unavailable ? 'Try again' : 'Sign in with Discord'}
                    </Button>
                </CardContent>}
            </Card>
        </main>;
    }

    if (loading || !userPermissions || loadedServer !== String(id)) return null;

    if (customDashboardInfo?.metadata?.maintenance && !userPermissions.is_admin && !userPermissions.can_manage_settings) {
        return <main className="grid flex-1 place-items-center p-6"><Card className="max-w-md"><CardHeader><h1 className="text-xl font-semibold">Dashboard under maintenance</h1><CardDescription>{customDashboardInfo.metadata.maintenance}</CardDescription></CardHeader></Card></main>;
    }
    if (pathname.endsWith('/live-panel') && !pathname.includes('/pages/')) {
        return (
            <div className="h-screen min-h-screen overflow-hidden bg-background text-foreground font-sans">
                <PermissionsProvider permissions={userPermissions}>
                    {children}
                </PermissionsProvider>
            </div>
        );
    }

    const apiLatencyLabel = apiLatencyState === 'error'
        ? 'Unavailable'
        : apiLatencyMs !== null
            ? `${apiLatencyMs}ms`
            : '...';
    const canManageDashboardSettings = userPermissions.is_admin || userPermissions.can_manage_settings;
    const canUseStandardDashboard = userPermissions.is_admin || userPermissions.can_access_dashboard;
    const dashboardHomeHref = isCustomDashboardHost ? `/custom-dashboard/${id}` : '/dashboard';
    const hasConfiguredCustomDashboard = Boolean(customDashboardInfo?.subdomain || customDashboardInfo?.hostname);
    const isCustomDashboardStyled = Boolean(customDashboardPreview || hasConfiguredCustomDashboard || isCustomDashboardHost);
    const customDashboardMetadata = customDashboardPreview?.metadata || customDashboardInfo?.metadata;
    const customDashboardTheme = getCustomDashboardTheme(
        customDashboardPreview?.theme
        || customDashboardInfo?.theme
        || DEFAULT_CUSTOM_DASHBOARD_THEME,
    );
    const customDashboardLayout = customDashboardPreview?.layout
        || customDashboardInfo?.layout
        || DEFAULT_CUSTOM_DASHBOARD_LAYOUT;
    const customDashboardBrand = isCustomDashboardStyled
        ? customDashboardMetadata?.title || customDashboardInfo?.name || 'Server'
        : customDashboardInfo?.name || 'Server';
    const customDashboardLogo = (isCustomDashboardStyled && customDashboardMetadata?.logoUrl)
        || (customDashboardInfo?.icon ? getDiscordGuildIconProxyUrl(String(id), customDashboardInfo.icon) : null);
    const customDashboardStyle: CSSProperties | undefined = isCustomDashboardStyled ? dashboardAccent(/^#[0-9a-f]{6}$/i.test(customDashboardMetadata?.accent || "") ? customDashboardMetadata!.accent! : customDashboardTheme.accent) : undefined;

    const utilityItems = [
        { label: "Home", icon: <HomeIcon />, href: `/dashboard/${id}`, hide: !canUseStandardDashboard },
        { label: "Staff Shifts", icon: <RolesIcon />, href: `/dashboard/${id}/staff-shifts`, hide: !(userPermissions.is_admin || userPermissions.can_view_staff_shifts || userPermissions.can_manage_staff_shifts) },
        {
            label: "Verification",
            icon: <VerificationIcon />,
            href: `/dashboard/${id}/verification`,
            hide: !canUseStandardDashboard
        },
        {
            label: "Modules",
            icon: <ModulesIcon />,
            href: `/dashboard/${id}/modules`,
            hide: !canManageDashboardSettings
        },
    ].filter(item => !item.hide);

    const order = new Map((customDashboardMetadata?.navigation || '').split('\n').map((line,index)=>{
        const [original,label] = line.split('|').map(part=>part.trim());
        return [original,{label,index}] as const;
    }));
    const workspace = utilityItems.sort((a,b)=>(order.get(a.label)?.index??Infinity)-(order.get(b.label)?.index??Infinity))
        .map(item=>({...item,label:order.get(item.label)?.label || item.label}));
    const resources = (customDashboardMetadata?.resources || '').split('\n').flatMap(line=>{
        const [label,address] = line.split('|').map(part=>part.trim());
        const href=dashboardUrl(address);
        return label && href ? [{label,href,icon:<LucideFileText/>}] : [];
    });
    const settingItems = [
        {
            label: "Overview",
            icon: <OverviewIcon />,
            href: `/dashboard/${id}/settings`,
            hide: !canManageDashboardSettings
        },
        {
            label: "Roles",
            icon: <RolesIcon />,
            href: `/dashboard/${id}/settings/roles`,
            hide: !canManageDashboardSettings
        },
        {
            label: "Commands",
            icon: <CommandsIcon />,
            href: `/dashboard/${id}/settings/commands`,
            hide: !canManageDashboardSettings
        },
        {
            label: "Reports",
            icon: <SettingsReportsIcon />,
            href: `/dashboard/${id}/settings/reports`,
            hide: !canManageDashboardSettings
        },
        {
            label: "Dashboard",
            icon: <DashboardIcon />,
            href: `/dashboard/${id}/settings/dashboard`,
            hide: !canManageDashboardSettings || !hasCustomDashboardSetup
        },
        {
            label: "Page builder",
            icon: <LucideFileText />,
            href: root + '/settings/pages',
            hide: !canManageDashboardSettings || !hasCustomDashboardSetup
        },
        {
            label: "/cmds Logs",
            icon: <ScrollIcon />,
            href: `/dashboard/${id}/settings/logs`,
            hide: !userPermissions.is_admin && !userPermissions.can_view_logs
        },
    ].filter(item => !item.hide);

    return (
        <DashboardChrome
            key={pathname}
            groups={[
                { label: 'Workspace', items: workspace },
                ...(resources.length ? [{label:'Resources',items:resources}]:[]),
                ...published.groups,
                { label: 'Settings', items: settingItems },
            ]}
            serverId={String(id)}
            footerLabel={customDashboardMetadata?.footer}
            brand={customDashboardBrand}
            brandIconUrl={customDashboardLogo}
            userName={session?.user?.name || 'Discord user'}
            userAvatarUrl={getDiscordMediaProxyUrl(session?.user?.image)}
            latency={apiLatencyLabel}
            online={apiLatencyState === 'ready'}
            homeHref={dashboardHomeHref}
            customHost={isCustomDashboardHost}
            layout={customDashboardLayout}
            style={customDashboardStyle}
        >
            <BrandPreferences metadata={customDashboardInfo?.metadata}/>
            <PermissionsProvider permissions={userPermissions}>
                {(customPath || pathname === root) && published.loading ? <Status>Loading dashboard…</Status>
                    : current && published.payload ? <Published key={current.id} id={String(id)} page={current} payload={published.payload} edit={canManageDashboardSettings}/>
                    : children}
            </PermissionsProvider>
        </DashboardChrome>
    );
}
