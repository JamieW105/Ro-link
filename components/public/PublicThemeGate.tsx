'use client';
import type { ReactNode } from 'react';
import { usePathname, useSelectedLayoutSegment } from 'next/navigation';
import styles from '@/components/dashboard/theme.module.css';
import { isPublicSiteRoute } from '@/lib/siteRoutes';

export function PublicThemeGate({ children }: { children: ReactNode }) {
    const pathname = usePathname();
    // Rewritten custom domains can still have "/" in the address bar.
    const dashboard = useSelectedLayoutSegment() === 'custom-dashboard' || pathname.startsWith('/custom-dashboard');
    const publicPage = isPublicSiteRoute(pathname) && !dashboard;
    return publicPage ? <div data-public-theme className={`dice-ui-public dice-ui-dashboard min-h-dvh bg-background text-foreground ${styles.theme}`}>{children}</div> : children;
}
