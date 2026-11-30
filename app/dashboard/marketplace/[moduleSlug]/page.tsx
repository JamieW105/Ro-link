import type { Metadata } from 'next';
import { headers } from 'next/headers';

import { DEFAULT_MODULE_PREVIEW_IMAGE, getMainModuleCover, getPublishedModuleBySlug } from '@/lib/modulePreview';
import { trimModuleString } from '@/lib/modules';
import { getSiteUrl } from '@/lib/seo';
import { isSiteTestingAuthHost } from '@/lib/siteTestingDomain';

import MarketplaceClient from '../MarketplaceClient';

type RouteContext = {
    params: Promise<{
        moduleSlug: string;
    }>;
};

export async function generateMetadata(context: RouteContext): Promise<Metadata> {
    const { moduleSlug } = await context.params;
    const [addonModule, requestHeaders] = await Promise.all([getPublishedModuleBySlug(moduleSlug), headers()]);
    const moduleName = trimModuleString(addonModule?.name, 120) || 'Marketplace Module';
    const description = trimModuleString(addonModule?.description?.replace(/\s+/g, ' '), 160)
        || 'View this module on the Ro-Link marketplace.';
    const title = `${moduleName} | Ro-Link Public Modules`;
    const modulePath = `/dashboard/marketplace/${encodeURIComponent(addonModule?.slug || moduleSlug)}`;
    const host = requestHeaders.get('host')?.toLowerCase() || '';
    const siteUrl = isSiteTestingAuthHost(host) ? new URL(`https://${host}`) : getSiteUrl();
    const url = new URL(modulePath, siteUrl).href;
    const hasCover = Boolean(getMainModuleCover(addonModule));
    const image = new URL(hasCover ? `${modulePath}/preview-image` : DEFAULT_MODULE_PREVIEW_IMAGE, siteUrl).href;

    return {
        title,
        description,
        alternates: {
            canonical: url,
        },
        openGraph: {
            title,
            description,
            url,
            siteName: 'Ro-Link',
            type: 'website',
            images: [{ url: image, alt: hasCover ? `${moduleName} cover` : 'Ro-Link' }],
        },
        twitter: {
            card: hasCover ? 'summary_large_image' : 'summary',
            title,
            description,
            images: [image],
        },
    };
}

export default async function MarketplaceModulePage(context: RouteContext) {
    const { moduleSlug } = await context.params;

    return <MarketplaceClient moduleSlug={moduleSlug} />;
}
