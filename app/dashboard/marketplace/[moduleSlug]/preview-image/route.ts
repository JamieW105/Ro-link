import { MODULE_COVER_BUCKET } from '@/lib/moduleCovers';
import { DEFAULT_MODULE_PREVIEW_IMAGE, getMainModuleCover, getPublishedModuleBySlug } from '@/lib/modulePreview';
import { getSupabaseAdmin } from '@/lib/supabaseAdmin';

export async function GET(_request: Request, { params }: { params: Promise<{ moduleSlug: string }> }) {
    const { moduleSlug } = await params;
    const addonModule = await getPublishedModuleBySlug(moduleSlug);
    if (!addonModule) return new Response(null, { status: 404 });

    const cover = getMainModuleCover(addonModule);
    if (cover && process.env.SUPABASE_SERVICE_ROLE_KEY) {
        const { data, error } = await getSupabaseAdmin().storage.from(MODULE_COVER_BUCKET).download(cover);
        if (!error && data) {
            return new Response(data, {
                headers: {
                    'Content-Type': 'image/webp',
                    'X-Content-Type-Options': 'nosniff',
                    'Cache-Control': 'public, max-age=300',
                },
            });
        }
    }

    return new Response(null, { status: 307, headers: { Location: DEFAULT_MODULE_PREVIEW_IMAGE } });
}
