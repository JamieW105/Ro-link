import Link from 'next/link';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { feeds } from '@/lib/dashboardPages';
import { PageIcon } from '@/components/dashboard/PageIcon';
export default function WidgetGuide() {
  return (
    <main className="mx-auto max-w-4xl space-y-6 p-6">
      <h1 className="flex items-center gap-3 text-2xl font-semibold">
        <PageIcon name="dashboard" />
        Build dashboard widgets
      </h1>
      <Link href="/docs#dashboard-widgets" className="inline-block underline underline-offset-4">
        Widget reference and publishing guide
      </Link>
      <Card>
        <CardHeader>
          <CardTitle>Declare a widget in your server entrypoint</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <p>
            Add a single Luau comment for each widget. Keep each JSON object on
            one line. Give each widget a stable ID so page layouts survive
            updates.
          </p>
          <pre className="overflow-auto whitespace-pre-wrap rounded-md bg-muted p-4 text-sm">
            {
              '-- @rolink-widget {"id":"warnings","title":"Runtime warnings","source":"runtime","display":"table","filter":"warn","columns":[{"field":"created_at","label":"Time"},{"field":"message","label":"Warning"}]}'
            }
          </pre>
          <p>
            Choose a source from {feeds.join(', ')}. Use the source response
            field names for columns. Table displays the chosen fields. Bars uses
            the first column as a label and the last as a number. Count counts
            matching entries. Sum totals the first column. Use lowercase display
            names.
          </p>
          <p>
            Use up to 20 widgets per module and 10 columns per widget. Optional
            description and filter fields accept plain text. Filters match a
            substring of each row. Network requests, scripts, HTML and custom
            actions are unavailable.
          </p>
          <p>
            Submit your module for review. Once published, communities can
            install and enable it, then choose Add widget in the page builder.
            Each member needs access to the underlying data. Disabling the
            module hides its widgets.
          </p>
          <h2 className="font-semibold">Custom module data</h2>
          <p>
            To supply your own rows, use the runtime source and add an event
            name to your declaration. Emit matching JSON in a server log. The
            widget reads recent matching server logs for members with runtime
            log access. Never print secrets or private player data.
          </p>
          <pre className="whitespace-pre-wrap break-words rounded-md bg-muted p-4 text-sm">{`-- @rolink-widget {"id":"sales","title":"Sales","source":"runtime","event":"store-sales","display":"table","columns":[{"field":"product","label":"Product"},{"field":"amount","label":"Coins"}]}
print("[widget:store-sales] " .. game:GetService("HttpService"):JSONEncode({product = "Helmet", amount = 15}))`}</pre>
        </CardContent>
      </Card>
    </main>
  );
}
