import {
  canManageReports,
  requireDashboardAccess,
} from '@/lib/serverDashboardAccess';
import { getSupabaseAdmin } from '@/lib/supabaseAdmin';
export async function GET(req: Request) {
  const id = new URL(req.url).searchParams.get('serverId') || '';
  const access = await requireDashboardAccess(id, canManageReports);
  if ('error' in access) return access.error;
  const { data, error } = await getSupabaseAdmin()
    .from('moderation_appeals')
    .select('status,created_at,discord_thread_url')
    .eq('target_type', 'DISCORD_SERVER')
    .eq('target_id', id)
    .in('status', ['OPEN', 'REVIEWING'])
    .order('created_at', { ascending: false })
    .limit(200);
  return error
    ? Response.json({ error: 'Unable to load appeals.' }, { status: 500 })
    : Response.json(data);
}
