import { NextResponse } from 'next/server';

import { getOwnedModule } from '@/lib/moduleIde';
import { requireModuleIdeUser, noStoreJson } from '@/lib/moduleIdeAuth';
import { getSupabaseAdmin } from '@/lib/supabaseAdmin';

export const dynamic = 'force-dynamic';
type Context = { params: Promise<{ moduleId: string }> };

export async function GET(_req: Request, context: Context) {
    const auth = await requireModuleIdeUser();
    if ('error' in auth) return auth.error;
    const { moduleId } = await context.params;
    if (!await getOwnedModule(moduleId, auth.discordUserId)) return NextResponse.json({ error: 'Module not found.' }, { status: 404 });
    const versionId = new URL(_req.url).searchParams.get('id');
    if (versionId) {
        const result = await getSupabaseAdmin().from('addon_module_versions')
            .select('package').eq('module_id', moduleId).eq('id', versionId).maybeSingle();
        if (result.error) return NextResponse.json({ error: result.error.message }, { status: 500 });
        if (!result.data) return NextResponse.json({ error: 'Version not found.' }, { status: 404 });
        return noStoreJson({ files: result.data.package?.files || [] });
    }
    const { data, error } = await getSupabaseAdmin().from('addon_module_versions').select('id, version, project_revision, format_version, package_hash, created_at').eq('module_id', moduleId).order('created_at', { ascending: false });
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return noStoreJson({ versions: data || [] });
}
