'use client';
import { useEffect, useState, useRef } from 'react';
import {
  FileText,
  Home,
  Clock,
  Users,
  Shield,
  Terminal,
  BookOpen,
  ChartColumn,
  Flag,
  Server,
  Settings,
  Megaphone,
} from 'lucide-react';
import Link from 'next/link';
import type { Page, Book, Definition } from '@/lib/dashboardPages';
import { Button } from '@/components/ui/button';
import { Status } from '@/components/ui/status';
import { PageGrid } from './Widgets';

export const pageIcons = {
  FileText,
  Home,
  Clock,
  Users,
  Shield,
  Terminal,
  BookOpen,
  ChartColumn,
  Flag,
  Server,
  Settings,
  Megaphone,
};
type Payload = {
  book: Book;
  widgets: Definition[];
  checks: Record<string, string[]>;
};
export function usePublished(id: string, enabled: boolean) {
  const [result, set] = useState<{ id: string; payload?: Payload }>();
  useEffect(() => {
    if (!enabled) return;
    let active = true;
    async function read() {
      try {
        const r = await fetch('/api/dashboard/pages?serverId=' + id, {
          cache: 'no-store',
        });
        const payload = r.ok ? await r.json() : undefined;
        if (active) set({ id, payload: payload?.book ? payload : undefined });
      } catch {
        if (active) set({ id });
      }
    }
    void read();
    const timer = setInterval(read, 60000);
    window.addEventListener('dashboard-published', read);
    return () => {
      active = false;
      clearInterval(timer);
      window.removeEventListener('dashboard-published', read);
    };
  }, [id, enabled]);
  const current = enabled && result?.id === id ? result : undefined;
  const payload = current?.payload;
  const groups = new Map<
    string,
    { label: string; href: string; icon: React.ReactNode }[]
  >();
  for (const page of payload?.book.pages || []) {
    if (page.hidden || page.id === payload?.book.home) continue;
    const Icon = pageIcons[page.icon];
    const list = groups.get(page.group) || [];
    list.push({
      label: page.title,
      href: '/dashboard/' + id + '/pages/' + page.slug,
      icon: <Icon />,
    });
    groups.set(page.group, list);
  }
  return {
    payload,
    loading: enabled && !current,
    groups: [...groups].map(([label, items]) => ({ label, items })),
  };
}
export function Published({
  id,
  page,
  payload,
  edit,
}: {
  id: string;
  page: Page;
  payload: Payload;
  edit: boolean;
}) {
  const Icon = pageIcons[page.icon];
  const seen = useRef('');
  useEffect(() => {
    if (seen.current === page.id) return;
    seen.current = page.id;
    void fetch('/api/dashboard/pages?serverId=' + id, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ pageId: page.id, item: 'visit' }),
    }).catch(() => {});
  }, [id, page.id]);
  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-2">
        <h1 className="flex items-center gap-3 break-words text-2xl font-semibold tracking-tight">
          <Icon className="size-6 shrink-0 text-sky-500" />
          {page.title}
        </h1>
        {edit && (
          <Button variant="outline" asChild>
            <Link href={'/dashboard/' + id + '/settings/pages?page=' + page.id}>
              Edit page
            </Link>
          </Button>
        )}
      </div>
      {page.widgets.length ? (
        <PageGrid
          page={page}
          ctx={{
            serverId: id,
            pageId: page.id,
            library: payload.widgets,
            checks: payload.checks,
          }}
        />
      ) : (
        <Status>No visible widgets</Status>
      )}
    </div>
  );
}
