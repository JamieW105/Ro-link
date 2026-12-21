'use client';

import Image from 'next/image';
import { useState, type CSSProperties } from 'react';
import { ExternalLink, LogIn } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Status } from '@/components/ui/status';
import {
  getCustomDashboardTheme,
  type CustomDashboardMetadata,
  type CustomDashboardTheme,
} from '@/lib/customDashboardSettings';

export function dashboardAccent(accent: string) {
  const rgb = [1,3,5].map(i=>parseInt(accent.slice(i,i+2),16)/255).map(n=>n<=.04045?n/12.92:((n+.055)/1.055)**2.4);
  const dark = .2126*rgb[0]+.7152*rgb[1]+.0722*rgb[2] < .179;
  return {
    '--dice-primary': accent,
    '--dice-primary-foreground': dark ? 'white' : 'black',
    '--dice-ring': accent,
  } as CSSProperties;
}

export function CustomSignIn({
  metadata,
  hostname,
  theme,
  name,
  icon,
  state = 'ready',
  onSignIn,
}: {
  metadata?: CustomDashboardMetadata;
  hostname?: string;
  theme?: CustomDashboardTheme;
  name?: string;
  icon?: string | null;
  state?: 'ready' | 'checking' | 'denied' | 'unavailable' | 'reauthenticate';
  onSignIn?: () => void;
}) {
  const [broken, setBroken] = useState('');
  const logo = metadata?.logoUrl || icon;
  const title = metadata?.title || name || 'Community';
  const messages = {
    ready: metadata?.description || 'Sign in with Discord to check your access to this dashboard.',
    checking: 'Checking dashboard access…',
    denied: metadata?.denied || 'Your account does not have dashboard access. Contact the server owner for help.',
    unavailable: 'Dashboard access could not be checked. Please try again.',
    reauthenticate: 'Your Discord session has expired. Sign in again to continue.',
  };
  const heading = <>{title} Dashboard</>;
  return (
    <Card
      className="w-full min-w-0 max-w-md text-center"
      style={dashboardAccent(metadata?.accent || getCustomDashboardTheme(theme).accent)}
    >
      <CardHeader className="items-center gap-3">
        <Image
          unoptimized
          src={logo && broken !== logo ? logo : '/Media/Ro-LinkIcon.png'}
          alt=""
          width={56}
          height={56}
          className="size-14 rounded-xl object-cover"
          onError={() => setBroken(logo || '')}
        />
        {hostname && <Status className="max-w-full whitespace-normal break-all">{hostname}</Status>}
        {onSignIn ? (
          <h1 className="text-xl font-semibold [overflow-wrap:anywhere]">{heading}</h1>
        ) : (
          <CardTitle className="text-xl [overflow-wrap:anywhere]">{heading}</CardTitle>
        )}
        <CardDescription role="status" className="[overflow-wrap:anywhere]">
          {messages[state]}
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-2">
        {state === 'unavailable' && (
          <Button type="button" onClick={() => window.location.reload()}>
            Try again
          </Button>
        )}
        {(state === 'ready' || state === 'reauthenticate') && (
          <Button type="button" disabled={!onSignIn} onClick={onSignIn}>
            <LogIn />
            Sign in with Discord
          </Button>
        )}
        {metadata?.supportUrl && (
          <Button asChild variant="outline">
            <a href={metadata.supportUrl} target="_blank" rel="noopener noreferrer">
              Contact support
              <ExternalLink />
            </a>
          </Button>
        )}
      </CardContent>
    </Card>
  );
}
