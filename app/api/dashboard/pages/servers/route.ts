import { requireDashboardAccess } from '@/lib/serverDashboardAccess';
import { getSupabaseAdmin } from '@/lib/supabaseAdmin';
export async function GET(req: Request) {
  const id = new URL(req.url).searchParams.get('serverId') || '';
  const access = await requireDashboardAccess(id);
  if ('error' in access) return access.error;
  const db = getSupabaseAdmin();
  const [server, live] = await Promise.all([
    db.from('servers').select('place_id').eq('id', id).maybeSingle(),
    db
      .from('live_servers')
      .select('id,player_count,players,updated_at')
      .eq('server_id', id)
      .gte('updated_at', new Date(Date.now() - 300000).toISOString())
      .order('updated_at', { ascending: false }),
  ]);
  if (server.error || live.error)
    return Response.json(
      { error: 'Unable to load game servers.' },
      { status: 500 },
    );
  return Response.json(
    live.data.map((r: Record<string, unknown>) => ({
      ...r,
      place_id: server.data?.place_id,
    })),
  );
}
