import Link from 'next/link';
import {
    Check, ClipboardList, IdCard, KeyRound, ListChecks, Plug, Server, ShieldCheck, type LucideIcon,
} from 'lucide-react';
import { PublicFooter } from '@/components/public/PublicFooter';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Status } from '@/components/ui/status';
import { getDiscordBotInviteUrl } from '@/lib/discordInvite';
import { getSiteContent } from '@/lib/siteContent';

export const revalidate = 60;

const featureIcons = new Map<string, LucideIcon>([
    ['servers', Server],
    ['moderation', ShieldCheck],
    ['identity', IdCard],
    ['permissions', KeyRound],
    ['reports', ClipboardList],
    ['setup-tools', Plug],
]);

export default async function FeaturesPage() {
    const content = await getSiteContent('features');
    const features = content.sections.filter((feature) => feature.enabled);

    return (
        <>
            <main className="rl-public-page" id="top">
                <section className="border-b border-border bg-background" aria-labelledby="features-title">
                    <div className="rl-shell py-10 text-center lg:py-16">
                        <p className="rl-eyebrow justify-center">{content.eyebrow}</p>
                        <h1 className="mx-auto max-w-4xl wrap-anywhere text-[clamp(2.5rem,5vw,4.5rem)] leading-[1.02] font-semibold tracking-[-0.05em]" id="features-title">
                            {content.title}{' '}
                            <span className="block text-muted-foreground">{content.highlightedTitle}</span>
                        </h1>
                        <p className="mx-auto mt-5 max-w-xl text-base leading-7 text-muted-foreground lg:text-lg">{content.intro}</p>
                        <div className="mt-6 flex flex-wrap justify-center gap-3">
                            {features.length > 0 && (
                                <Button asChild><a href="#feature-overview">Explore features</a></Button>
                            )}
                            <Button asChild variant="outline"><Link href="/docs">Read the docs</Link></Button>
                        </div>
                    </div>
                </section>

                {features.length > 0 && (
                    <div className="rl-shell pt-8 pb-10 lg:pt-10 lg:pb-14">
                        <nav id="feature-overview" aria-labelledby="feature-index-title" className="scroll-mt-24" tabIndex={-1}>
                            <h2 id="feature-index-title" className="mb-3 text-sm font-medium text-muted-foreground">On this page</h2>
                            <ul className="grid grid-cols-2 gap-2 lg:grid-cols-3">
                                {features.map((feature) => {
                                    const Icon = featureIcons.get(feature.id) ?? ListChecks;
                                    return (
                                        <li className="min-w-0" key={feature.id}>
                                            <Button asChild variant="outline" className="h-full min-h-9 w-full justify-start gap-2.5 px-3 text-left whitespace-normal sm:px-4">
                                                <a href={`#${feature.id}`}>
                                                    <Icon aria-hidden="true" className="size-4 text-muted-foreground" />
                                                    <span className="min-w-0 wrap-anywhere">{feature.title}</span>
                                                </a>
                                            </Button>
                                        </li>
                                    );
                                })}
                            </ul>
                        </nav>

                        <div className="mt-6 grid gap-4 md:grid-cols-2 lg:gap-5">
                            {features.map((feature) => (
                                <Card className="min-w-0 scroll-mt-24 target:ring-2 target:ring-ring md:only:col-span-2" id={feature.id} key={feature.id} aria-labelledby={`${feature.id}-title`} tabIndex={-1}>
                                    <CardHeader className="gap-3">
                                        <div className="flex flex-wrap items-start gap-x-3 gap-y-2">
                                            <CardTitle id={`${feature.id}-title`} className="min-w-0 wrap-anywhere text-xl leading-snug">{feature.title}</CardTitle>
                                            {feature.comingSoon && <Status render={<span />} variant="default">Coming soon</Status>}
                                        </div>
                                        <CardDescription className="wrap-anywhere text-base leading-7">{feature.description}</CardDescription>
                                    </CardHeader>
                                    <CardContent>
                                        <ul className="grid gap-3 border-t border-border pt-4 text-base leading-6">
                                            {feature.items.map((item, index) => (
                                                <li className="flex items-start gap-3" key={index}>
                                                    <Check aria-hidden="true" className="mt-1 size-4 shrink-0 text-muted-foreground" />
                                                    <span className="min-w-0 wrap-anywhere">{item}</span>
                                                </li>
                                            ))}
                                        </ul>
                                    </CardContent>
                                </Card>
                            ))}
                        </div>
                    </div>
                )}

                <div className={`rl-shell pb-12 lg:pb-16${features.length ? '' : ' pt-10'}`}>
                    <Card className="flex flex-col items-start gap-5 p-6 sm:flex-row sm:items-center sm:justify-between">
                        <CardHeader className="p-0">
                            <CardTitle className="text-xl leading-snug">Ready to set up Ro-Link?</CardTitle>
                            <CardDescription className="text-base">Install the bot, then follow the guided connection flow.</CardDescription>
                        </CardHeader>
                        <Button asChild variant="default"><a href={getDiscordBotInviteUrl()} target="_blank" rel="noopener noreferrer">Install Ro-Link</a></Button>
                    </Card>
                </div>
            </main>
            <PublicFooter />
        </>
    );
}
