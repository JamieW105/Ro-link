'use client';
import { useEffect } from 'react';
import { useTheme } from 'next-themes';
import type { CustomDashboardMetadata } from '@/lib/customDashboardSettings';
export function BrandPreferences({
  metadata,
}: {
  metadata?: CustomDashboardMetadata;
}) {
  const { setTheme } = useTheme();
  const mode = metadata?.mode,
    icon = metadata?.favicon;
  useEffect(() => {
    if (!mode || localStorage.getItem('rolink-theme')) return;
    setTheme(
      mode === 'system'
        ? matchMedia('(prefers-color-scheme: dark)').matches
          ? 'dark'
          : 'light'
        : mode,
    );
  }, [mode, setTheme]);
  useEffect(() => {
    if (!icon) return;
    const link = document.createElement('link');
    link.rel = 'icon';
    link.href = icon;
    document.head.append(link);
    return () => link.remove();
  }, [icon]);
  return null;
}
