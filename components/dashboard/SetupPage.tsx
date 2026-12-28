'use client';

import { useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { useSession } from "next-auth/react";
import { useParams, useRouter } from "next/navigation";
import { ArrowRight, Check, Copy, ExternalLink, Eye, EyeOff, Pencil } from "lucide-react";
import { usePermissions } from "@/context/PermissionsContext";
import { PageIcon } from "@/components/dashboard/PageIcon";
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Status, StatusLabel } from "@/components/ui/status";

const INSTALLER_PLUGIN_URL = "https://create.roblox.com/store/asset/87859041511603/RoLink-installer";
const CREATOR_URL = "https://create.roblox.com/dashboard";
const hint = "text-sm leading-relaxed text-muted-foreground";
const external = "inline-flex items-center gap-1 font-medium text-foreground underline underline-offset-4";

type Config = {
    api_key?: string | null;
    place_id?: string | null;
    universe_id?: string | null;
    open_cloud_key?: string | null;
};

export default function DashboardSetupPage() {
    const { id } = useParams<{ id: string }>();
    const permissions = usePermissions();
    if (!permissions.is_admin && !permissions.can_manage_settings) {
        return <p role="alert">You need permission to manage settings to connect a game.</p>;
    }
    return <GameConnection key={id} id={id} />;
}

function GameConnection({ id }: { id: string }) {
    const { data: session } = useSession();
    const userId = (session?.user as { id?: string } | undefined)?.id;
    const router = useRouter();
    const heading = useRef<HTMLHeadingElement>(null);
    const [config, setConfig] = useState<Config | null>(null);
    const [editing, setEditing] = useState(false);
    const [visible, setVisible] = useState(false);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState("");
    const [copied, setCopied] = useState(false);
    const configured = Boolean(config?.api_key);

    useEffect(() => {
        if (!userId) return;
        const controller = new AbortController();
        async function load() {
            try {
                const guildResponse = await fetch("/api/guilds", { signal: controller.signal });
                if (!guildResponse.ok) throw new Error();
                const guilds: { id: string; permissions?: string }[] = await guildResponse.json();
                const guild = guilds.find(entry => entry.id === id);
                if (!guild || (guild.permissions === "0" && userId === "953414442060746854")) {
                    router.push(`/dashboard/${id}`);
                    return;
                }
                const response = await fetch(`/api/dashboard/server-config?serverId=${encodeURIComponent(id)}`, {
                    cache: "no-store", signal: controller.signal,
                });
                if (!response.ok) throw new Error();
                const data: Config | null = await response.json();
                if (controller.signal.aborted) return;
                setConfig(data ?? {});
                setEditing(!data?.api_key);
            } catch {
                if (!controller.signal.aborted) setError("Couldn’t load game details. Refresh the page to try again.");
            }
        }
        load();
        return () => controller.abort();
    }, [id, router, userId]);

    function editDetails(next: boolean) {
        setError("");
        setCopied(false);
        setVisible(false);
        setEditing(next);
        heading.current?.focus({ preventScroll: true });
        heading.current?.scrollIntoView({ block: "nearest" });
    }

    async function save(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        const values = new FormData(event.currentTarget);
        setSaving(true);
        setError("");
        try {
            const response = await fetch("/api/dashboard/server-config", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ serverId: id, apiKey: config?.api_key || "", ...Object.fromEntries(values) }),
            });
            const data = await response.json();
            if (!response.ok || !data?.api_key) {
                setError(data?.error || "Couldn’t save game details. Check your entries and try again.");
                return;
            }
            setConfig(data);
            editDetails(false);
        } catch {
            setError("Couldn’t save game details. Check your connection and try again.");
        } finally {
            setSaving(false);
        }
    }

    async function copyKey() {
        if (!config?.api_key) return;
        try {
            await navigator.clipboard.writeText(config.api_key);
            setCopied(true);
            setError("");
        } catch {
            setCopied(false);
            setError("Clipboard unavailable. Show the security key and copy it manually.");
        }
    }

    if (!config) return <p role={error ? "alert" : "status"} className={hint}>{error || "Loading game details…"}</p>;

    return (
        <div className="mx-auto w-full max-w-4xl space-y-6">
            <header className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-2">
                    <PageIcon name="setup" />
                    <div>
                        <h1 ref={heading} tabIndex={-1} className="text-2xl font-semibold tracking-tight outline-none">Game connection</h1>
                        <p className={hint}>Link your Roblox experience to this Discord server.</p>
                    </div>
                </div>
                {!editing && <Button type="button" variant="outline" onClick={() => editDetails(true)}>
                    <Pencil size={15} /> Edit game details
                </Button>}
            </header>

            {editing ? (
                <Card>
                    <CardHeader>
                        <CardTitle>Game details</CardTitle>
                        <CardDescription>Use IDs and an Open Cloud key from the same experience. You’ll get a separate key for the Studio plugin.</CardDescription>
                    </CardHeader>
                    <form onSubmit={save}>
                        <CardContent>
                            <fieldset disabled={saving} className="grid min-w-0 gap-6 sm:grid-cols-2">
                                <div className="space-y-2">
                                    <label htmlFor="placeId" className="text-sm font-medium">Place ID</label>
                                    <Input id="placeId" name="placeId" required inputMode="numeric" pattern="[0-9]+" title="Enter digits only" placeholder="1234567890" defaultValue={config.place_id || ""} />
                                    <p className={hint}>Copy the number after <code>/games/</code> in your Roblox game URL.</p>
                                </div>
                                <div className="space-y-2">
                                    <label htmlFor="universeId" className="text-sm font-medium">Universe ID</label>
                                    <Input id="universeId" name="universeId" required inputMode="numeric" pattern="[0-9]+" title="Enter digits only" placeholder="9876543210" defaultValue={config.universe_id || ""} />
                                    <p className={hint}>Open your game in <a className={external} href={`${CREATOR_URL}/creations/experiences`} target="_blank" rel="noreferrer">Creator Dashboard <ExternalLink size={12} /></a> and copy the number after <code>/experiences/</code> in the URL.</p>
                                </div>
                                <div className="space-y-2 sm:col-span-2">
                                    <div className="flex flex-wrap items-center justify-between gap-2 text-sm font-medium">
                                        <label htmlFor="openCloudKey">Open Cloud API key</label>
                                        <a className={external} href={`${CREATOR_URL}/open-cloud`} target="_blank" rel="noreferrer">Create API key <ExternalLink size={13} /></a>
                                    </div>
                                    <Input id="openCloudKey" name="openCloudKey" type="password" required pattern=".*\S.*" autoComplete="off" placeholder="Paste your Roblox API key" defaultValue={config.open_cloud_key || ""} />
                                    <p className={hint}>Create the key as the experience owner. Grant Messaging Service (Publish) and User API (Read) for this experience.</p>
                                </div>
                            </fieldset>
                            {error && <p role="alert" className="mt-4 text-sm text-destructive">{error}</p>}
                        </CardContent>
                        <CardFooter className="flex-wrap justify-end border-t border-border pt-4">
                            {configured && <Button type="button" variant="outline" disabled={saving} onClick={() => editDetails(false)}>Cancel</Button>}
                            <Button type="submit" disabled={saving}>{saving ? "Saving…" : "Save and continue"} <ArrowRight size={16} /></Button>
                        </CardFooter>
                    </form>
                </Card>
            ) : (
                <Card>
                    <CardHeader className="flex-row flex-wrap items-center justify-between gap-3 border-b border-border">
                        <CardTitle>Finish setup in Roblox Studio</CardTitle>
                        <Status><Check size={14} /><StatusLabel>Game details saved</StatusLabel></Status>
                    </CardHeader>
                    <CardContent>
                        <ol className="divide-y divide-border">
                            <li className="flex gap-4 py-6">
                                <StepNumber value={1} />
                                <div className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-4">
                                    <div className="min-w-0 flex-1 basis-72 space-y-1">
                                        <h3 className="font-semibold">Install the Ro-Link plugin</h3>
                                        <p className={hint}>Get the installer from the Creator Store. Open your game in Studio and launch Ro-Link from the Plugins tab.</p>
                                    </div>
                                    <Button asChild><a href={INSTALLER_PLUGIN_URL} target="_blank" rel="noreferrer">Open plugin <ExternalLink size={15} /></a></Button>
                                </div>
                            </li>
                            <li className="flex gap-4 py-6">
                                <StepNumber value={2} />
                                <div className="min-w-0 flex-1 space-y-3">
                                    <div className="space-y-1">
                                        <h3 className="font-semibold">Paste your security key</h3>
                                        <p className={hint}>Paste this key only into the Ro-Link installer. It sets up the game scripts for you.</p>
                                    </div>
                                    <div className="flex flex-wrap gap-2">
                                        <div className="relative min-w-0 flex-1 basis-56">
                                            <Input aria-label="Security key" className="pr-11 font-mono" readOnly autoComplete="off" type={visible ? "text" : "password"} value={config.api_key || ""} />
                                            <Button type="button" variant="ghost" size="icon" className="absolute right-0 top-0 size-9" aria-label={visible ? "Hide security key" : "Show security key"} onClick={() => setVisible(!visible)}>
                                                {visible ? <EyeOff size={16} /> : <Eye size={16} />}
                                            </Button>
                                        </div>
                                        <Button type="button" variant="outline" onClick={copyKey} aria-live="polite">
                                            {copied ? <><Check size={15} /> Key copied</> : <><Copy size={15} /> Copy security key</>}
                                        </Button>
                                    </div>
                                    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
                                </div>
                            </li>
                            <li className="flex gap-4 pt-6">
                                <StepNumber value={3} />
                                <div className="min-w-0 space-y-2">
                                    <h3 className="font-semibold">Publish and check the connection</h3>
                                    <p className={hint}>Enable HTTP requests in Studio’s security settings. Enable API services if your game requires them. Publish the place, join a new server, then check Live servers on your dashboard.</p>
                                    <Button asChild variant="link" className="px-0"><Link href={`/dashboard/${id}`}>View dashboard <ArrowRight size={15} /></Link></Button>
                                </div>
                            </li>
                        </ol>
                    </CardContent>
                </Card>
            )}
        </div>
    );
}

function StepNumber({ value }: { value: number }) {
    return <span aria-hidden="true" className="grid size-7 shrink-0 place-items-center rounded-full bg-muted text-sm font-medium">{value}</span>;
}
