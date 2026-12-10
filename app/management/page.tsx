"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowRight, Ban, BriefcaseBusiness, ClipboardList, Server } from "lucide-react";
import { PageIcon } from "@/components/dashboard/PageIcon";
import { useManagementGroups } from "@/components/management/ManagementShell";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardTitle, CardHeader } from "@/components/ui/card";
import { Stat, StatLabel, StatValue, StatIndicator } from "@/components/ui/stat";

type ManagementStats = {
  totalServers: number;
  activeApplications: number;
  totalSubmissions: number;
  blockedServers: number;
};

const metrics = [
  { label: "Total Servers", key: "totalServers", icon: Server },
  { label: "Active Jobs", key: "activeApplications", icon: BriefcaseBusiness },
  { label: "Job Submissions", key: "totalSubmissions", icon: ClipboardList },
  { label: "Blocked Servers", key: "blockedServers", icon: Ban },
] as const;

export default function ManagementOverview() {
  const groups = useManagementGroups();
  const [stats, setStats] = useState<ManagementStats | null>();
  const loading = stats === undefined;

  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/management/stats", { signal: controller.signal })
      .then((res) => {
        if (!res.ok) throw new Error("Unable to load management statistics");
        return res.json();
      })
      .then((data) => setStats(data))
      .catch(() => {
        if (!controller.signal.aborted) setStats(null);
      });
    return () => controller.abort();
  }, []);

  return (
    <div className="@container space-y-6 md:space-y-8">
      <header>
        <h1 className="flex items-center gap-3 text-2xl font-semibold tracking-tight text-foreground">
          <PageIcon name="overview" compact /> Management Overview
        </h1>
        <p className="mt-1 text-muted-foreground">
          See Ro-Link activity and open the tools you have access to.
        </p>
      </header>

      <section aria-label="Ro-Link activity" aria-busy={loading}>
        {stats === null ? (
          <p role="status" className="rounded-xl border border-border bg-card p-4 text-muted-foreground">
            Ro-Link activity could not be loaded.
          </p>
        ) : (
          <div className="grid grid-cols-2 gap-3 @min-[44rem]:grid-cols-4">
            {metrics.map(({ label, key, icon: Icon }) => (
              <Stat key={key} className="gap-x-2 p-3 sm:p-4">
                <StatLabel>{label}</StatLabel>
                <StatValue className="tabular-nums">
                  {loading ? <span aria-label="Loading">—</span> : stats[key].toLocaleString()}
                </StatValue>
                <StatIndicator className="bg-transparent">
                  <Icon className="size-4" aria-hidden="true" />
                </StatIndicator>
              </Stat>
            ))}
          </div>
        )}
      </section>

      {groups.length > 0 ? (
        <section aria-labelledby="management-tools">
          <h2 id="management-tools" className="mb-3 text-lg font-semibold tracking-tight">
            Management tools
          </h2>
          <div className="grid items-start gap-4 @min-[36rem]:grid-cols-2 @min-[58rem]:grid-cols-3">
            {groups.map(({ name, sections }) => (
              <Card key={name} className="min-w-0">
                <CardHeader className="border-b border-border px-4 py-3">
                  <CardTitle className="text-sm leading-5">{name}</CardTitle>
                </CardHeader>
                <CardContent className="p-2">
                  <ul>
                    {sections.map(({ name, href, description, icon: Icon }) => (
                      <li key={href}>
                        <Button
                          asChild
                          variant="ghost"
                          className="h-auto w-full justify-start gap-3 px-2 py-2.5 text-left whitespace-normal"
                        >
                          <Link href={href}>
                            <Icon aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
                            <span className="min-w-0 flex-1">
                              <span className="block font-semibold">{name}</span>
                              <span className="block text-xs font-normal text-muted-foreground">{description}</span>
                            </span>
                            <ArrowRight aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
                          </Link>
                        </Button>
                      </li>
                    ))}
                  </ul>
                </CardContent>
              </Card>
            ))}
          </div>
        </section>
      ) : (
        <p className="text-muted-foreground">Your role has access to the overview.</p>
      )}
    </div>
  );
}
