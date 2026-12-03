import type { MetadataRoute } from 'next';
import { getSiteUrl } from '@/lib/seo';

export default function sitemap(): MetadataRoute.Sitemap {
    const siteUrl = getSiteUrl();
    const publicPages = [
        '/',
        '/features',
        '/pricing',
        '/docs',
        '/posts',
        '/careers',
        '/report',
        '/dgsu',
        '/privacy',
        '/terms',
        '/terms/modules/create',
        '/terms/modules/use',
    ];

    return publicPages.map((path) => ({ url: new URL(path, siteUrl).href }));
}
