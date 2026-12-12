import { PageIcon } from '@/components/dashboard/PageIcon';
import { ThemeToggle } from '@/components/dashboard/ThemeToggle';
import { Card, CardHeader, CardDescription, CardContent } from '@/components/ui/card';

export default async function CustomDashboardNotFoundPage({
  searchParams,
}: {
  searchParams: Promise<{ subdomain?: string }>;
}) {
  const { subdomain } = await searchParams;
  return (
    <main className="grid min-h-dvh place-items-center bg-background p-6 text-foreground">
      <div className="absolute right-4 top-4">
        <ThemeToggle />
      </div>
      <Card className="w-full min-w-0 max-w-md text-center">
        <CardHeader>
          <h1 className="flex items-center justify-center gap-3 text-xl font-semibold">
            <PageIcon name="dashboard" />
            Dashboard not found
          </h1>
          <CardDescription className="break-all">
            No custom dashboard is configured for {subdomain || 'this address'}.
          </CardDescription>
        </CardHeader>
        <CardContent className="text-sm">Check the address or ask your server owner for an updated link.</CardContent>
      </Card>
    </main>
  );
}
