import type { MetadataRoute } from 'next';
import { getSiteUrl } from '@/lib/seo';

export default function robots(): MetadataRoute.Robots {
    return {
        rules: {
            userAgent: '*',
            allow: ['/', '/dashboard/marketplace/*'],
            disallow: ['/dashboard/marketplace/create', '/dashboard', '/management', '/custom-dashboard'],
        },
        sitemap: new URL('/sitemap.xml', getSiteUrl()).href,
    };
}
