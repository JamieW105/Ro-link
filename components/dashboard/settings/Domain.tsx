'use client';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Card,
  CardHeader,
  CardContent,
  CardTitle,
  CardDescription,
} from '@/components/ui/card';
import { useDashboardFeedback } from '../DashboardFeedback';
export function Domain({ id }: { id: string }) {
  const url = '/api/dashboard/custom-dashboard/domain?serverId=' + id;
  const [current, set] = useState(''),
    [host, edit] = useState(''),
    [busy, wait] = useState(false),
    [message, report] = useState('');
  const { confirm } = useDashboardFeedback();
  useEffect(() => {
    let active = true;
    fetch(url)
      .then((r) => r.json())
      .then((d) => {
        if (active) {
          set(d.hostname || '');
          report(d.error || '');
        }
      })
      .catch(() => {
        if (active) report('Domain settings unavailable.');
      });
    return () => {
      active = false;
    };
  }, [url]);
  async function change(method: string) {
    if (
      current &&
      !(await confirm('Disconnect ' + current + ' from this dashboard?'))
    )
      return;
    wait(true);
    try {
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ hostname: host }),
      });
      const data = await res.json();
      if (!res.ok) throw Error(data.error);
      set(data.hostname);
      edit('');
      report(data.hostname ? 'Verified' : 'Disconnected');
    } catch (e) {
      report((e as Error).message);
    } finally {
      wait(false);
    }
  }
  return (
    <Card>
      <CardHeader>
        <CardTitle>Community domain</CardTitle>
        <CardDescription>
          Connect an HTTPS hostname to this deployment. Visitors continue to the
          Ro-Link subdomain for secure sign-in.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3 text-sm">
        {current ? (
          <p className="break-all">{current}</p>
        ) : (
          <>
            <label className="grid gap-2">
              Hostname
              <Input
                placeholder="staff.example.com"
                value={host}
                onChange={(e) => edit(e.target.value)}
              />
            </label>
            <p className="break-all text-muted-foreground">
              Add a TXT record at _rolink.{host || 'staff.example.com'} with
              value <code>rolink-dashboard={id}</code>.
            </p>
          </>
        )}
        <Button
          type="button"
          variant="outline"
          disabled={busy || (!current && !host)}
          onClick={() => change(current ? 'DELETE' : 'POST')}
        >
          {current ? 'Disconnect domain' : 'Verify and connect'}
        </Button>
        {message && <p role="status">{message}</p>}
      </CardContent>
    </Card>
  );
}
