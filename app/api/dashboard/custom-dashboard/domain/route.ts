import { resolveTxt } from 'node:dns/promises';
import {
  canManageSettings,
  requireDashboardAccess,
} from '@/lib/serverDashboardAccess';
import { getSupabaseAdmin } from '@/lib/supabaseAdmin';
import { getRolinkRootDomains } from '@/lib/customDashboardDomains';

async function handle(req: Request) {
  const id = new URL(req.url).searchParams.get('serverId') || '';
  const access = await requireDashboardAccess(id, canManageSettings);
  if ('error' in access) return access.error;
  const db = getSupabaseAdmin();
  const { data, error } = await db
    .from('custom_dashboard_domains')
    .select('id')
    .eq('server_id', id)
    .order('created_at')
    .limit(1)
    .maybeSingle();
  if (error || !data)
    return Response.json(
      { error: 'Custom dashboard required.' },
      { status: 404 },
    );
  const table = () => db.from('dashboard_aliases');
  if (req.method === 'GET') {
    const current = await table()
      .select('hostname')
      .eq('dashboard_id', data.id)
      .maybeSingle();
    return current.error
      ? Response.json({ error: 'Domain storage unavailable.' }, { status: 503 })
      : Response.json({ hostname: current.data?.hostname || '' });
  }
  if (req.method === 'DELETE') {
    const result = await table().delete().eq('dashboard_id', data.id);
    return result.error
      ? Response.json(
          { error: 'Could not disconnect domain.' },
          { status: 500 },
        )
      : Response.json({ hostname: '' });
  }
  const body = await req.json().catch(() => null);
  const host = String(body?.hostname || '')
    .trim()
    .toLowerCase();
  if (
    !/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(host) ||
    host.length > 240 ||
    getRolinkRootDomains().some(
      (root) => host === root || host.endsWith('.' + root),
    )
  )
    return Response.json(
      { error: 'Enter a community hostname without a protocol or path.' },
      { status: 400 },
    );
  const records = await resolveTxt('_rolink.' + host).catch(() => []);
  if (!records.some((parts) => parts.join('') === 'rolink-dashboard=' + id))
    return Response.json(
      { error: 'TXT record not found. Check your DNS settings and try again.' },
      { status: 400 },
    );
  const result = await table().upsert({
    dashboard_id: data.id,
    hostname: host,
    verified_at: new Date().toISOString(),
  });
  return result.error
    ? Response.json(
        {
          error:
            'Unable to register this domain. It may be linked to another dashboard.',
        },
        { status: 409 },
      )
    : Response.json({ hostname: host });
}
export { handle as GET, handle as POST, handle as DELETE };
