import { getServerSession } from 'next-auth';
import { authOptions } from '@/app/api/auth/[...nextauth]/route';
import { getSupabaseAdmin } from '@/lib/supabaseAdmin';
import { moduleWidgets } from '@/lib/dashboardPages';

// Return public presentation metadata only. Never send module code or query configuration.
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ moduleId: string }> },
) {
  if (!(await getServerSession(authOptions))?.user)
    return Response.json({ error: 'Unauthorized' }, { status: 401 });
  const { moduleId } = await params;
  const { data, error } = await getSupabaseAdmin()
    .from('addon_modules')
    .select('source_code')
    .eq('id', moduleId)
    .eq('status', 'PUBLISHED')
    .maybeSingle();
  if (error || !data) return Response.json({ widgets: [] }, { status: 404 });
  try {
    return Response.json({
      widgets: moduleWidgets(data.source_code).map(
        ({ title, description }) => ({ title, description }),
      ),
    });
  } catch {
    return Response.json({ widgets: [] });
  }
}
