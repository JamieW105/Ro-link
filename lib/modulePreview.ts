import { isModuleCoverPath } from './moduleCovers';
import { trimModuleString } from './modules';
import { supabase } from './supabase';

export const DEFAULT_MODULE_PREVIEW_IMAGE = '/Media/Ro-LinkIcon.png';

type ModulePreviewRow = {
    slug: string;
    name: string | null;
    description: string | null;
    cover_images: string[] | null;
};

export function getMainModuleCover(module: ModulePreviewRow | null) {
    const cover = module?.cover_images?.[0];
    return isModuleCoverPath(cover) ? cover : null;
}

export async function getModulePreviewBySlug(moduleSlug: string) {
    const slug = trimModuleString(moduleSlug, 80);
    if (!slug || !process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) return null;

    const { data, error } = await supabase
        .from('addon_modules')
        .select('slug, name, description, cover_images')
        .eq('slug', slug)
        .in('status', ['PENDING_REVIEW', 'PUBLISHED'])
        .abortSignal(AbortSignal.timeout(3000))
        .maybeSingle<ModulePreviewRow>();

    if (error) {
        console.error('[Marketplace] Failed to load module metadata', {
            moduleSlug: slug,
            error: error.message,
        });
        return null;
    }

    return data;
}
