import NextAuth from "next-auth"
import type { AuthOptions, Session } from "next-auth"
import DiscordProvider from "next-auth/providers/discord"
import { type NextRequest, NextResponse } from "next/server"
import { dashboardSignInUrl } from "@/lib/authOrigin"
import { isCustomDashboardCallback, getPrimaryRolinkRootDomain, getSharedDashboardCookieDomain, isAllowedDashboardUrl } from "@/lib/customDashboardDomains"
import { DGSU_BAN_AUTH_ERROR } from "@/lib/dgsuBanConstants"
import { findDgsuBanForDiscordLogin, findDgsuBanForUser } from "@/lib/dgsuBans"
import { getDiscordOAuthConfig, isDiscordOAuthConfigured } from "@/lib/discordOAuthConfig"
import { SITE_TESTING_DOMAIN } from "@/lib/siteTestingDomain"
import { getSupabaseAdmin } from "@/lib/supabaseAdmin"

type TokenShape = {
    accessToken?: string
    refreshToken?: string
    accessTokenExpires?: number
    dgsuBanned?: boolean
    error?: string
    errorCode?: string
    errorDescription?: string
    sub?: string
}

type DiscordAccount = {
    access_token?: string
    refresh_token?: string
    expires_at?: number
    expires_in?: number
} | null

const cookieDomain = getSharedDashboardCookieDomain()
const secureCookies = process.env.NODE_ENV === "production"
    || Boolean(process.env.NEXTAUTH_URL?.startsWith("https://"))
const discordOAuthConfig = getDiscordOAuthConfig()

function sessionCookieOptions(domain: string): AuthOptions["cookies"] {
    return {
        sessionToken: {
            name: `${secureCookies ? "__Secure-" : ""}next-auth.session-token`,
            options: {
                httpOnly: true,
                sameSite: "lax",
                path: "/",
                secure: secureCookies,
                domain,
            },
        },
    }
}

async function refreshDiscordAccessToken(token: TokenShape) {
    if (!token.refreshToken) {
        return {
            ...token,
            accessToken: undefined,
            refreshToken: undefined,
            accessTokenExpires: 0,
            error: "RefreshAccessTokenError",
            errorCode: "missing_refresh_token",
        }
    }

    try {
        const response = await fetch("https://discord.com/api/oauth2/token", {
            method: "POST",
            headers: {
                "Content-Type": "application/x-www-form-urlencoded",
            },
            body: new URLSearchParams({
                client_id: discordOAuthConfig.clientId,
                client_secret: discordOAuthConfig.clientSecret,
                grant_type: "refresh_token",
                refresh_token: token.refreshToken,
            }),
        })

        const refreshedTokens = await response.json()

        if (!response.ok) {
            const discordError = typeof refreshedTokens?.error === "string"
                ? refreshedTokens.error
                : "discord_token_refresh_failed"
            const description = typeof refreshedTokens?.error_description === "string"
                ? refreshedTokens.error_description
                : "Discord token refresh failed."

            console.warn("[AUTH] Discord access token refresh rejected", {
                error: discordError,
                userId: token.sub,
            })

            return {
                ...token,
                accessToken: undefined,
                refreshToken: discordError === "invalid_grant" ? undefined : token.refreshToken,
                accessTokenExpires: 0,
                error: "RefreshAccessTokenError",
                errorCode: discordError,
                errorDescription: description,
            }
        }

        return {
            ...token,
            accessToken: refreshedTokens.access_token,
            accessTokenExpires: Date.now() + Number(refreshedTokens.expires_in || 0) * 1000,
            refreshToken: refreshedTokens.refresh_token || token.refreshToken,
            error: undefined,
            errorCode: undefined,
            errorDescription: undefined,
        }
    } catch (error) {
        console.error("[AUTH] Failed to refresh Discord access token", {
            error: error instanceof Error ? error.message : error,
            userId: token.sub,
        })

        return {
            ...token,
            accessToken: undefined,
            refreshToken: undefined,
            accessTokenExpires: 0,
            error: "RefreshAccessTokenError",
            errorCode: "refresh_request_failed",
        }
    }
}

export const authOptions: AuthOptions = {
    providers: [
        DiscordProvider({
            clientId: discordOAuthConfig.clientId,
            clientSecret: discordOAuthConfig.clientSecret,
            // Validate Discord's callback iss parameter (RFC 9207).
            issuer: "https://discord.com",
            authorization: { params: { scope: 'identify guilds' } },
        }),
    ],
    pages: {
        signIn: "/auth/signin",
    },
    cookies: cookieDomain ? sessionCookieOptions(cookieDomain) : undefined,
    callbacks: {
        async jwt({ token, account }: { token: TokenShape; account?: DiscordAccount }) {
            if (account) {
                token.accessToken = account.access_token
                token.refreshToken = account.refresh_token
                token.accessTokenExpires = account.expires_at
                    ? account.expires_at * 1000
                    : Date.now() + Number(account.expires_in || 0) * 1000
                token.dgsuBanned = false
                token.error = undefined
                token.errorCode = undefined

                const discordUserId = String(token.sub || "").trim()
                if (discordUserId) {
                    try {
                        const ban = await findDgsuBanForDiscordLogin(getSupabaseAdmin(), {
                            discordUserId,
                            discordAccessToken: account.access_token,
                        })
                        token.dgsuBanned = Boolean(ban)
                        if (ban) {
                            console.warn("[AUTH] DGSU banned account signed in for appeal access", {
                                discordUserId,
                                banTargetType: ban.target_type,
                                banTargetId: ban.target_id,
                            })
                        }
                    } catch (error) {
                        console.error("[AUTH] DGSU login check failed", {
                            discordUserId,
                            error: error instanceof Error ? error.message : error,
                        })
                    }
                }
                return token
            }

            if (token.error === "RefreshAccessTokenError") {
                return token
            }

            if (typeof token.accessTokenExpires === "number" && Date.now() < token.accessTokenExpires - 60_000) {
                return token
            }

            return refreshDiscordAccessToken(token)
        },
        async session({ session, token }: { session: Session; token: TokenShape }) {
            session.accessToken = token.accessToken
            session.error = token.error
            if (session.user) {
                session.user.id = token.sub
            }

            if (token.sub) {
                try {
                    const ban = await findDgsuBanForUser(getSupabaseAdmin(), {
                        discordUserId: token.sub,
                    })

                    if (ban || token.dgsuBanned) {
                        console.warn("[AUTH] Existing session belongs to DGSU banned account", {
                            discordUserId: token.sub,
                            banTargetType: ban?.target_type,
                            banTargetId: ban?.target_id,
                        })
                        session.error = DGSU_BAN_AUTH_ERROR
                    }
                } catch (error) {
                    console.error("[AUTH] DGSU session check failed", {
                        discordUserId: token.sub,
                        error: error instanceof Error ? error.message : error,
                    })
                }
            }

            return session
        },
        async redirect({ url, baseUrl }: { url: string; baseUrl: string }) {
            if (url.startsWith('/')) return `${baseUrl}${url}`
            if (url === baseUrl || url.startsWith(baseUrl + "/")) return url
            if (isAllowedDashboardUrl(url)) return url
            return baseUrl
        }
    },
    secret: process.env.AUTH_SECRET || process.env.NEXTAUTH_SECRET,
    // Add debugging in development
    debug: process.env.NODE_ENV === 'development',
}

const nextAuthHandler = NextAuth(authOptions)
// Without NEXTAUTH_URL, Vercel can infer a deployment hostname unrelated
// to the domain the visitor is using. Scope sessions to the actual site.
const primaryRoot = getPrimaryRolinkRootDomain()
const primaryAuthHandler = NextAuth({
    ...authOptions,
    cookies: sessionCookieOptions(`.${primaryRoot}`),
})
const testingAuthHandler = NextAuth({
    ...authOptions,
    cookies: sessionCookieOptions(`.${SITE_TESTING_DOMAIN}`),
})

async function handler(request: NextRequest, context: { params: Promise<{ nextauth: string[] }> }) {
    const { nextauth } = await context.params
    const host = (request.headers.get("x-forwarded-host") ?? request.headers.get("host") ?? request.nextUrl.hostname)
        .split(",")[0].trim().toLowerCase().split(":")[0]
    // NextAuth v4 on Vercel builds redirect_uri from the incoming host.
    // Even a direct signIn("discord") must start a fresh flow on the main
    // site so its host-only state and CSRF cookies reach the callback.
    const dashboard = `https://${host}/`
    if (isCustomDashboardCallback(dashboard)) {
        const destination = dashboardSignInUrl(dashboard, dashboard)
        const headers = { "Cache-Control": "no-store" }
        if (nextauth[0] === "providers") {
            return NextResponse.json({
                discord: {
                    id: "discord", name: "Discord", type: "oauth",
                    signinUrl: destination.origin + "/api/auth/signin/discord",
                    callbackUrl: destination.origin + "/api/auth/callback/discord",
                },
            }, { headers })
        }
        if (nextauth[0] === "signin") {
            const form = request.method === "POST" ? await request.formData().catch(() => null) : null
            const value = form?.get("callbackUrl") || request.nextUrl.searchParams.get("callbackUrl")
            if (typeof value === "string") {
                const target = URL.parse(value, dashboard)
                if (target && target.origin === new URL(dashboard).origin && isCustomDashboardCallback(target.href)) {
                    destination.searchParams.set("callbackUrl", target.href)
                }
            }
            if (form?.get("json") === "true") return NextResponse.json({ url: destination.href }, { headers })
            return NextResponse.redirect(destination, { status: 303, headers })
        }
    }
    if (nextauth[0] === "signin" && nextauth[1] === "discord" && !isDiscordOAuthConfigured()) {
        console.warn("[AUTH] Configure DISCORD_OAUTH_CLIENT_ID and DISCORD_OAUTH_CLIENT_SECRET (or DISCORD_CLIENT_ID and DISCORD_CLIENT_SECRET) in .env.local, then restart the server.")
        const destination = new URL("/auth/signin?error=Configuration", request.url)
        const form = request.method === "POST" ? await request.clone().formData() : null
        const callbackUrl = form?.get("callbackUrl") || request.nextUrl.searchParams.get("callbackUrl")
        if (typeof callbackUrl === "string") destination.searchParams.set("callbackUrl", callbackUrl)
        if (form?.get("json") === "true") return NextResponse.json({ url: destination.toString() })
        return NextResponse.redirect(destination, 303)
    }

    if (host === SITE_TESTING_DOMAIN || host.endsWith("." + SITE_TESTING_DOMAIN)) {
        return testingAuthHandler(request, context)
    }
    if (!process.env.NEXTAUTH_COOKIE_DOMAIN?.trim() && primaryRoot.includes(".")
        && (host === primaryRoot || host.endsWith("." + primaryRoot))) {
        return primaryAuthHandler(request, context)
    }
    return nextAuthHandler(request, context)
}

export { handler as GET, handler as POST }

