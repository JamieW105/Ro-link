import { SITE_TESTING_DOMAIN, isSiteTestingAuthHost } from './siteTestingDomain';
import { getRolinkRootDomains, isCustomDashboardCallback } from './customDashboardDomains';

export function getCanonicalAuthOrigin(callbackUrl?: string) {
    const origin = resolveAuthOrigin(callbackUrl);
    // The testing site has a separate session cookie and Discord callback.
    if (process.env.VERCEL === '1' && callbackUrl && isCustomDashboardCallback(callbackUrl)
        && new URL(callbackUrl).hostname.endsWith('.' + SITE_TESTING_DOMAIN)) {
        return origin && isSiteTestingAuthHost(new URL(origin).hostname)
            ? origin : 'https://' + SITE_TESTING_DOMAIN;
    }
    return origin;
}

function resolveAuthOrigin(callbackUrl?: string) {
    // Use the same origin as NextAuth/Discord's registered callback. Inferring
    // an apex from the destination can disagree with a configured www host.
    const configured = process.env.NEXTAUTH_URL?.trim()
        || process.env.NEXT_PUBLIC_AUTH_BASE_URL?.trim()
        || process.env.NEXT_PUBLIC_CANONICAL_AUTH_URL?.trim();
    if (!configured) {
        // Preserve the custom-dashboard handoff when no auth URL is set.
        try {
            const callback = new URL(callbackUrl || '');
            if (!['http:', 'https:'].includes(callback.protocol)) return undefined;
            const root = getRolinkRootDomains().find((domain) => (
                callback.hostname === domain || callback.hostname.endsWith(`.${domain}`)
            ));
            return root ? `${callback.protocol}//${root}` : undefined;
        } catch {
            return undefined;
        }
    }

    try {
        const url = new URL(configured);
        if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) return undefined;
        return url.origin;
    } catch {
        return undefined;
    }
}
