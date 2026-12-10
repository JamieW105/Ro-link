"use client";

import { useSession } from "next-auth/react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { createContext, useContext, useEffect, useState } from "react";
import { ArrowLeft, ChevronRight, LayoutDashboard, Menu } from "lucide-react";
import {
  DashboardHeader,
  DashboardBrand,
} from "@/components/dashboard/DashboardHeader";
import { ThemeToggle } from "@/components/dashboard/ThemeToggle";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogClose,
  DialogTrigger,
} from "@/components/ui/dialog";
import { LoadingState } from "@/app/management/SiteContentFields";
import { cn } from "@/lib/utils";
import styles from "@/components/dashboard/theme.module.css";
import {
  getManagementGroups,
  getManagementSubpage,
  managementOverview,
} from "./managementNavigation";

const ManagementNavigationContext = createContext<ReturnType<typeof getManagementGroups>>([]);

export function useManagementGroups() {
  return useContext(ManagementNavigationContext);
}

function ManagementBreadcrumb({ pathname }: { pathname: string }) {
  const groups = useManagementGroups();
  const isOverview = pathname === managementOverview.href;
  const section = groups.flatMap(({ sections }) => sections).find(({ href }) =>
    pathname === href || pathname.startsWith(`${href}/`),
  );
  const subpage = section && pathname !== section.href
    ? getManagementSubpage(section, pathname)
    : undefined;
  const linkClass = "rounded-sm text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring";

  return (
    <nav aria-label="Breadcrumb" className="min-w-0 text-sm">
      <ol className="flex min-w-0 items-center gap-1.5 sm:gap-2">
        <li className="shrink-0">
          {isOverview ? (
            <span className="text-muted-foreground">Management</span>
          ) : (
            <Link href={managementOverview.href} className={linkClass}>
              <LayoutDashboard aria-hidden="true" className="size-4 sm:hidden" />
              <span className="sr-only sm:not-sr-only">Management</span>
            </Link>
          )}
        </li>
        {(isOverview || section) && (
          <li className="flex min-w-0 items-center gap-1.5 sm:gap-2">
            <ChevronRight aria-hidden="true" className="size-3.5 shrink-0 text-muted-foreground" />
            {subpage && section ? (
              <Link href={section.href} className={cn(linkClass, "truncate")}>
                {section.name}
              </Link>
            ) : (
              <span aria-current="page" className="truncate font-medium">
                {section?.name ?? managementOverview.name}
              </span>
            )}
          </li>
        )}
        {subpage && (
          <li className="flex min-w-0 items-center gap-1.5 sm:gap-2">
            <ChevronRight aria-hidden="true" className="size-3.5 shrink-0 text-muted-foreground" />
            <span aria-current="page" className="truncate font-medium">{subpage}</span>
          </li>
        )}
      </ol>
    </nav>
  );
}

export default function ManagementShell({
  children,
}: {
  children: React.ReactNode;
}) {
  const { data: session, status } = useSession();
  const pathname = usePathname();
  const [perms, setPerms] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [isNavOpen, setIsNavOpen] = useState(false);
  const userId = session?.user?.id;
  const owner = userId === "953414442060746854";

  useEffect(() => {
    let cancelled = false;
    setPerms([]);
    if (status === "loading") return;
    if (!userId || owner) {
      setLoading(false);
      return;
    }
    setLoading(true);
    fetch("/api/management/check")
      .then(async (res) => (res.ok ? res.json() : { permissions: [] }))
      .then((data) => {
        if (!cancelled) setPerms(data.permissions || []);
      })
      .catch(() => {
        if (!cancelled) setPerms([]);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [userId, owner, status]);
  useEffect(() => {
    setIsNavOpen(false);
  }, [pathname]);

  const allowed = owner || perms.includes("RO_LINK_DASHBOARD");
  const groups = getManagementGroups(perms, owner);

  function navLink({ name, href, icon: Icon }: typeof managementOverview, mobile: boolean) {
    const current = pathname === href;
    const active = current || (href !== managementOverview.href && pathname.startsWith(`${href}/`));
    return (
      <Button
        asChild
        variant={active ? "secondary" : "ghost"}
        className={cn("w-full justify-start gap-2.5", active && "font-semibold")}
      >
        <Link
          href={href}
          aria-current={current ? "page" : active ? "location" : undefined}
          onClick={mobile ? () => setIsNavOpen(false) : undefined}
        >
          <Icon aria-hidden="true" className="size-4" />
          {name}
        </Link>
      </Button>
    );
  }

  function navigation(mobile = false) {
    return (
      <nav
        aria-label={mobile ? "Mobile management" : "Management"}
        className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-y-contain p-3"
      >
        {navLink(managementOverview, mobile)}
        {groups.map(({ name, sections }, index) => {
          const headingId = `management-${mobile ? "mobile" : "desktop"}-group-${index}`;
          return (
            <section key={name} aria-labelledby={headingId}>
              <h2 id={headingId} className="px-3 pb-1 text-xs font-medium text-muted-foreground">
                {name}
              </h2>
              <ul className="space-y-0.5">
                {sections.map((section) => (
                  <li key={section.href}>{navLink(section, mobile)}</li>
                ))}
              </ul>
            </section>
          );
        })}
      </nav>
    );
  }

  return (
    <div
      className={cn(
        styles.theme,
        styles.shell,
        "dice-ui-dashboard management-shell flex min-w-0 bg-background text-foreground",
      )}
    >
      {status === "loading" || loading ? (
        <div role="status" aria-label="Loading management" className="w-full">
          <LoadingState />
        </div>
      ) : !allowed ? (
        <main className="m-auto space-y-4 p-6 text-center">
          <ThemeToggle />
          <h1 className="text-2xl font-semibold">Access denied</h1>
          <p className="text-muted-foreground">
            You do not have permission to access the Ro-Link Management Dashboard.
          </p>
          <Button asChild>
            <Link href="/dashboard">Back to Dashboard</Link>
          </Button>
        </main>
      ) : (
        <ManagementNavigationContext.Provider value={groups}>
          <aside className="hidden min-h-0 w-56 shrink-0 flex-col border-r border-border bg-muted/30 md:flex lg:w-60">
            <div className="flex h-12 shrink-0 items-center border-b border-border px-4">
              <DashboardBrand href="/management" />
            </div>
            {navigation()}
            <div className="shrink-0 border-t border-border p-3">
              <p className="truncate px-3 py-2 text-xs text-muted-foreground">
                {session?.user?.name}
              </p>
              <Button asChild variant="ghost" className="w-full justify-start">
                <Link href="/dashboard">
                  <ArrowLeft aria-hidden="true" className="size-4" />
                  Exit Management
                </Link>
              </Button>
            </div>
          </aside>
          <Dialog open={isNavOpen} onOpenChange={setIsNavOpen}>
            <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
              <DashboardHeader>
                <div className="flex min-w-0 items-center gap-2">
                  <DialogTrigger asChild>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="size-8 shrink-0 md:hidden"
                      aria-label="Open navigation"
                    >
                      <Menu aria-hidden="true" className="size-4" />
                    </Button>
                  </DialogTrigger>
                  <ManagementBreadcrumb pathname={pathname} />
                </div>
                <ThemeToggle />
              </DashboardHeader>
              <main className="min-h-0 min-w-0 flex-1 overflow-y-auto overscroll-y-contain p-4 md:p-8">
                {children}
              </main>
              <footer className="flex h-9 shrink-0 items-center border-t border-border px-4 text-xs text-muted-foreground">
                Ro-Link management
              </footer>
            </div>
            <DialogContent className="inset-y-0 left-0 flex h-dvh w-72 max-w-[90vw] translate-x-0 translate-y-0 flex-col gap-0 rounded-none p-0">
              <DialogHeader className="shrink-0 border-b border-border p-4">
                <DialogTitle>Management navigation</DialogTitle>
                <DialogDescription className="sr-only">Choose a management page.</DialogDescription>
              </DialogHeader>
              {navigation(true)}
              <div className="shrink-0 space-y-2 border-t border-border p-3">
                <Button asChild variant="ghost" className="w-full justify-start">
                  <Link href="/dashboard">
                    <ArrowLeft aria-hidden="true" className="size-4" />
                    Exit Management
                  </Link>
                </Button>
                <DialogClose asChild>
                  <Button type="button" variant="outline" className="w-full">
                    Close navigation
                  </Button>
                </DialogClose>
              </div>
            </DialogContent>
          </Dialog>
        </ManagementNavigationContext.Provider>
      )}
    </div>
  );
}
