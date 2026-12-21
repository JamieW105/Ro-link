'use client';

import { BrandPreferences } from '@/components/dashboard/BrandPreferences';
import { CustomSignIn } from '@/components/dashboard/CustomSignIn';
import { ThemeToggle } from '@/components/dashboard/ThemeToggle';
import { Status } from '@/components/ui/status';
import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useSession } from 'next-auth/react';
import { getDiscordGuildIconProxyUrl } from '@/lib/discordMedia';
import {
  type CustomDashboardLayout,
  type CustomDashboardMetadata,
  type CustomDashboardTheme,
} from '@/lib/customDashboardSettings';

interface DashboardInfo {
  id: string;
  name: string;
  icon?: string | null;
  layout?: CustomDashboardLayout;
  theme?: CustomDashboardTheme;
  metadata?: CustomDashboardMetadata;
  hostname?: string;
}

interface DashboardPermissions {
  can_access_dashboard: boolean;
  can_view_staff_shifts: boolean;
  can_manage_staff_shifts: boolean;
  can_access_live_panel: boolean;
  is_admin: boolean;
}

export default function CustomDashboardLandingPage() {
  const { serverId } = useParams();
  const router = useRouter();
  const { status } = useSession();
  const [dashboard, setDashboard] = useState<DashboardInfo | null>(null);
  const [accessDenied, setAccessDenied] = useState(false);
  const [accessError, setAccessError] = useState<'reauthenticate' | 'unavailable' | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!serverId) return;

    async function loadDashboardInfo() {
      try {
        const res = await fetch(`/api/custom-dashboard/${encodeURIComponent(String(serverId))}`, { cache: 'no-store' });
        if (res.ok) {
          setDashboard(await res.json());
        } else if (res.status === 404) {
          router.replace('/custom-dashboard/not-found');
        } else setAccessError('unavailable');
      } catch {
        setAccessError('unavailable');
      } finally {
        setLoading(false);
      }
    }

    loadDashboardInfo();
  }, [router, serverId]);

  useEffect(() => {
    if (status !== 'authenticated' || !serverId) return;

    async function checkAccess() {
      try {
        const res = await fetch(`/api/user/permissions?serverId=${encodeURIComponent(String(serverId))}`, {
          cache: 'no-store',
        });
        if (!res.ok) {
          if (res.status === 401) {
            setAccessError('reauthenticate');
          } else if (res.status === 403) {
            setAccessDenied(true);
          } else {
            setAccessError('unavailable');
          }
          return;
        }

        const permissions = (await res.json()) as DashboardPermissions | null;
        if (permissions?.is_admin || permissions?.can_access_dashboard) {
          router.replace(`/dashboard/${serverId}`);
          return;
        }

        if (permissions?.can_view_staff_shifts || permissions?.can_manage_staff_shifts) {
          router.replace(`/dashboard/${serverId}/staff-shifts`);
          return;
        }
        setAccessDenied(true);
      } catch {
        setAccessError('unavailable');
      }
    }

    checkAccess();
  }, [router, serverId, status]);

  function handleSignIn() {
    window.location.href = `/api/auth/custom-dashboard?callbackUrl=${encodeURIComponent(window.location.href)}`;
  }

  return (
    <main className="grid min-h-dvh place-items-center bg-background p-6 text-foreground">
      <BrandPreferences metadata={dashboard?.metadata}/>
      <div className="absolute right-4 top-4">
        <ThemeToggle />
      </div>
      {loading || status === 'loading' ? (
        <Status role="status">Loading dashboard…</Status>
      ) : (
        <CustomSignIn
          metadata={dashboard?.metadata}
          hostname={dashboard?.hostname}
          theme={dashboard?.theme}
          name={dashboard?.name}
          icon={dashboard?.icon ? getDiscordGuildIconProxyUrl(dashboard.id, dashboard.icon) : null}
          state={accessError || (accessDenied ? 'denied' : status === 'authenticated' ? 'checking' : 'ready')}
          onSignIn={handleSignIn}
        />
      )}
    </main>
  );
}
