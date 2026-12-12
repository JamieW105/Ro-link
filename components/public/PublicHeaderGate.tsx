'use client';

import { usePathname, useSelectedLayoutSegment } from 'next/navigation';

import { PublicHeader } from '@/components/public/PublicHeader';
import { isPublicHeaderRoute } from '@/lib/siteRoutes';

export function PublicHeaderGate() {
    const pathname = usePathname();
    // Rewritten custom domains can still have "/" in the address bar.
    const dashboard = useSelectedLayoutSegment() === 'custom-dashboard' || pathname.startsWith('/custom-dashboard');

    return !dashboard && isPublicHeaderRoute(pathname) ? <PublicHeader /> : null;
}
