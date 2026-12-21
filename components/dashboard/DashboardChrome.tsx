"use client";

import { useState, type CSSProperties, type ReactNode } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { signOut } from "next-auth/react";
import * as Dialog from "@radix-ui/react-dialog";
import { ArrowLeft, ChevronDown, ChevronRight, LogOut, PanelLeft, X } from "lucide-react";
import { DashboardHeader } from "@/components/dashboard/DashboardHeader";
import { ThemeToggle } from "@/components/dashboard/ThemeToggle";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { Status, StatusIndicator } from "@/components/ui/status";
import styles from "./theme.module.css";
import { cn } from "@/lib/utils";
import type { CustomDashboardLayout } from "@/lib/customDashboardSettings";

type NavigationGroup = { label: string; items: { label: string; href: string; icon: ReactNode }[] };
type DashboardChromeProps = {
  children: ReactNode;
  groups: NavigationGroup[];
  serverId: string;
  brand: string;
  footerLabel?: string;
  brandIconUrl?: string | null;
  userName: string;
  userAvatarUrl?: string | null;
  latency: string;
  online: boolean;
  homeHref: string;
  customHost: boolean;
  layout: CustomDashboardLayout;
  style?: CSSProperties;
};

export function DashboardChrome({ children, groups: sections, serverId, footerLabel, brand, brandIconUrl, userName, userAvatarUrl, latency, online, homeHref, customHost, layout, style }: DashboardChromeProps) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [failedBrandIcon, setFailedBrandIcon] = useState<string | null>(null);
  const [failedAvatar, setFailedAvatar] = useState<string | null>(null);
  const byLabel = new Map<string, NavigationGroup>();
  for (const section of sections) {
    const existing = byLabel.get(section.label);
    if (existing) existing.items.push(...section.items);
    else byLabel.set(section.label, { ...section, items: [...section.items] });
  }
  const groups = [...byLabel.values()];
  const [selection, setCategory] = useState<string>();
  const category = (selection && byLabel.get(selection)?.items.length ? selection : undefined)
    ?? groups.find(group => group.items.some(item => item.href === pathname))?.label
    ?? groups.find(group => group.items.length)?.label;
  const active = groups.flatMap(group => group.items).find(item => item.href === pathname);
  const horizontal = layout === "spacious" || layout === "floating_dock";
  const drawer = layout === "minimalist_drawer";
  const compact = layout === "compact";
  const visibleGroups = layout === "split_sidebar" ? groups.filter(group => group.label === category) : groups;

  function navigation(mobile = false) {
    return <nav aria-label={mobile ? "Mobile dashboard" : "Dashboard"} className="min-h-0 flex-1 space-y-6 overflow-y-auto overscroll-y-contain px-3 py-5">
      {(mobile ? groups : visibleGroups).filter(group => group.items.length).map(group => <div key={group.label}>
        {(!compact || mobile) && <p className="mb-2 px-3 text-xs font-medium text-muted-foreground">{group.label}</p>}
        <div className="space-y-1">{group.items.map(item => <Button key={item.href + item.label} asChild variant="ghost" size="sm" className={cn("h-9 w-full justify-start gap-3 px-3 font-normal", pathname === item.href && "bg-accent font-medium text-accent-foreground", compact && !mobile && "justify-center px-0")}>
          <Link href={item.href} title={item.label} aria-label={item.label} aria-current={pathname === item.href ? "page" : undefined} onClick={() => { if (pathname === item.href) setOpen(false); }}>
            <span className="shrink-0 [&_svg]:size-4">{item.icon}</span>{(!compact || mobile) && <span className="truncate">{item.label}</span>}
          </Link>
        </Button>)}</div>
      </div>)}
    </nav>;
  }

  function brandHeader(mobile = false) {
    return <div className="flex h-12 shrink-0 items-center gap-2 border-b border-border px-4">
      <Link href={homeHref} aria-label={`${brand} workspace`} className="flex min-w-0 flex-1 items-center gap-2.5">
        {brandIconUrl && failedBrandIcon !== brandIconUrl
          ? <Image src={brandIconUrl} alt={`${brand} server icon`} width={32} height={32} unoptimized className="size-8 shrink-0 rounded-lg object-cover" onError={() => setFailedBrandIcon(brandIconUrl)} />
          : <span role="img" aria-label={`${brand} server icon unavailable`} className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-secondary text-xs font-medium">{brand.slice(0, 2).toUpperCase()}</span>}
        {(!compact || mobile) && <div className="min-w-0"><div className="truncate text-sm font-semibold">{brand}</div><div className="text-xs text-muted-foreground">Workspace</div></div>}
      </Link>
      {(!compact || mobile) && <ChevronDown className="size-4 text-muted-foreground" />}
    </div>;
  }

  function accountFooter(mobile = false) {
    const collapsed = compact && !mobile;
    return <div data-slot="sidebar-account" className="shrink-0 border-t border-border p-2">
      <div className={cn("flex items-center gap-2 rounded-md px-1 py-1", collapsed && "justify-center px-0")}>
        {userAvatarUrl && failedAvatar !== userAvatarUrl
          ? <Image src={userAvatarUrl} alt={`${userName}'s Discord avatar`} width={28} height={28} unoptimized className="size-7 shrink-0 rounded-full object-cover" onError={() => setFailedAvatar(userAvatarUrl)} />
          : <span role="img" aria-label={`${userName}'s avatar unavailable`} className="flex size-7 shrink-0 items-center justify-center rounded-full bg-secondary text-[10px] font-medium">{userName.slice(0, 2).toUpperCase()}</span>}
        {!collapsed && <><div className="min-w-0 flex-1"><p className="truncate text-xs font-medium">{userName}</p><p className="text-[10px] text-muted-foreground">Discord account</p></div><Button type="button" variant="ghost" size="icon" className="size-7" aria-label="Sign out" onClick={() => void signOut({callbackUrl:"/auth/signin"})}><LogOut className="size-3.5" /></Button></>}
      </div>
      {!collapsed && !customHost && <Button variant="ghost" size="sm" asChild className="mt-1 h-7 w-full justify-start gap-2 px-1 text-xs text-muted-foreground"><Link href="/dashboard"><ArrowLeft className="size-3.5" />Switch server</Link></Button>}
    </div>;
  }

  return <div className={cn(styles.theme, styles.shell, "dice-ui-dashboard custom-dashboard-shell dice-shell flex min-w-0 bg-background text-foreground")} data-dashboard-layout={layout} style={style}>
    {layout === "split_sidebar" && <div className="hidden w-14 flex-col items-center gap-2 border-r border-border bg-muted/40 py-5 md:flex">{groups.filter(group => group.items.length).map(group => <Button key={group.label} variant={category === group.label ? "secondary" : "ghost"} size="icon" aria-label={group.label} onClick={() => setCategory(group.label)}>{group.items[0]?.icon}</Button>)}</div>}
    {!horizontal && !drawer && <aside className={cn("hidden min-h-0 shrink-0 flex-col overflow-hidden border-r border-border bg-muted/30 md:flex", compact ? "w-16" : "w-60")}>
      {brandHeader()}
      {navigation()}
      {accountFooter()}
    </aside>}
    <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
      <DashboardHeader>
        <div className="flex min-w-0 items-center gap-3">
          <Dialog.Root open={open} onOpenChange={setOpen}>
            <Dialog.Trigger asChild><Button variant="ghost" size="icon" aria-label="Open navigation" className={cn("size-8", !drawer && "md:hidden")}><PanelLeft className="size-4" /></Button></Dialog.Trigger>
            <Dialog.Portal><Dialog.Overlay className="fixed inset-0 z-[160] bg-black/30" /><Dialog.Content className={cn(styles.theme, "dice-ui-dashboard fixed inset-y-0 left-0 z-[170] flex w-72 flex-col border-r border-border bg-background text-foreground shadow-lg")}>
              <Dialog.Title className="sr-only">Dashboard navigation</Dialog.Title><Dialog.Description className="sr-only">Choose a dashboard page.</Dialog.Description>
              {brandHeader(true)}{navigation(true)}{accountFooter(true)}
              <Dialog.Close asChild><Button variant="ghost" size="icon" aria-label="Close navigation" className="absolute right-2 top-1"><X className="size-4" /></Button></Dialog.Close>
            </Dialog.Content></Dialog.Portal>
          </Dialog.Root>
          <span className="hidden text-sm text-muted-foreground sm:inline">Workspace</span><ChevronRight className="hidden size-4 text-muted-foreground sm:block" /><span className="truncate text-sm font-medium">{active?.label === "Home" ? "Overview" : active?.label || "Dashboard"}</span>
        </div>
        <div className="flex shrink-0 items-center gap-2 sm:gap-3"><ThemeToggle /><Status variant={online ? "success" : "warning"} className="hidden border-0 bg-transparent px-0 text-xs sm:inline-flex"><StatusIndicator />{online ? "Connected" : "Checking connection"}</Status><Separator orientation="vertical" className="hidden h-4 sm:block" /><span className="hidden text-xs tabular-nums text-muted-foreground lg:block">{latency}</span></div>
      </DashboardHeader>
      {horizontal && <nav aria-label="Dashboard" className={cn("hidden shrink-0 items-center gap-1 overflow-x-auto border-b border-border bg-background px-6 py-2 md:flex", layout === "floating_dock" && "fixed bottom-4 left-1/2 z-40 max-w-[90vw] -translate-x-1/2 rounded-xl border p-2 shadow-md")}>{groups.flatMap(group => group.items).map(item => <Button key={item.href + item.label} asChild variant={pathname === item.href ? "secondary" : "ghost"} size="sm"><Link href={item.href}>{item.icon}{item.label}</Link></Button>)}</nav>}
      <main className={cn("dashboard-content-frame min-h-0 min-w-0 flex-1 overflow-y-auto overscroll-y-contain bg-background p-5 md:p-8", layout === "floating_dock" && "pb-24")}>
        <div className="mx-auto w-full max-w-[1440px]">{children}</div>
      </main>
      <footer className="flex h-9 shrink-0 items-center justify-between border-t border-border px-5 text-[11px] text-muted-foreground md:px-8"><span className="truncate">{footerLabel || 'Ro-Link workspace'}</span><span className="truncate">Server {serverId}</span></footer>
    </div>
  </div>;
}
