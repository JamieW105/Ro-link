# Custom dashboards

## Set up

Apply [the dashboard pages migration](supabase/migrations/20261221224437_dashboard_pages.sql) after the existing custom dashboard, module and staff shift schemas. Set the server-only `SUPABASE_SERVICE_ROLE_KEY`. The migration enables RLS, removes public table and RPC access, and attaches workspace data to the custom dashboard domain record. Removing that record permanently deletes its versions, domain alias and responses.

Configure a custom dashboard for a server in Management. Members with dashboard and settings access can open **Settings → Dashboard → Open page builder** or `/dashboard/{serverId}/settings/pages`. Existing servers retain their overview until a homepage is published. Publishing without a matching homepage restores the overview. Branding and domain settings are saved separately.

## Build and publish

1. Choose a template or a blank page. Give it a name, icon, group and lowercase URL slug. Custom pages are available at `/dashboard/{serverId}/pages/{slug}`.
2. Set the default homepage and any role assignments. A role can have one homepage. For members holding multiple roles, the first visible matching page in navigation order wins.
3. Choose **Add widget** and search by name or purpose, such as “task”. Pick **Third**, **Half** or **Full** for the width. Expand **Custom size and row** for finer control or **Schedule and visibility** to limit when and to whom a widget appears. Drag the handles to reorder pages and widgets. Drag the column count or focus it and press the arrow keys to resize. You can also set the width, height and row start in the widget editor. Narrow screens stack widgets.
4. Use preview to inspect different widths or simulate one configured role. Preview uses the editor's own authorized data, with widget mutations disabled. It does not impersonate another Discord account.
5. Save a draft or publish the entire workspace. Revision checks prevent overwriting a newer edit. The history panel lists the latest 100 snapshots. Restoring a snapshot loads it for editing. Publish to make it visible. Existing viewers refresh within a minute.

Role visibility requires at least one matching role when roles are selected. The additional permission is also required. Administrators bypass these visibility filters. Hiding a page from navigation keeps its URL available to authorized readers. Only the server filters published pages, scheduled widgets and marketplace definitions for delivery. Each data source and command retains its own access check. Maintenance pauses dashboard navigation and published page delivery for members. It does not revoke API permissions or stop game activity.

## Content and operations

- **FAQ** displays expandable answers. Enter one question and answer per line, separated by `|`, such as `Where do I start? | Open the handbook.`
- **Copyable text** lets readers copy a message or code sample, including line breaks. Only include text intended for everyone who can see the widget.
- **Goal progress** displays a manually updated value and target, such as `35 / 100`. The bar fills at the target and the numbers show any extra progress.
- **Team clock** compares UTC with each reader’s local date and time.
- Rich text supports headings, bold text and HTTPS links. Tables use a heading row and pipe-separated fields. Button groups take one `Label | pages/slug` or `Label | https://…` per line. Embeds allow sandboxed YouTube privacy-enhanced and Vimeo player URLs.
- Announcement acknowledgements and checklist items are per member. Changing the content, title or start time creates a new set of responses. Page views count visits, including repeat visits. Times are entered in local time and stored in UTC.
- Game logs use up to 200 recent runtime events. Set the job ID, log level, origin, text filter, entry count and refresh interval independently for each widget. Game server locations require explicit `job ID | latitude | longitude | label` entries. The map uses Natural Earth coastlines via world-atlas.
- The directory requires the Discord Server Members intent. It matches configured dashboard roles, shows active shift status and displays up to 200 matching staff among the first 10,000 guild members. Shift history and activity use the existing report windows. Manual controls require manual shifts and a linked account. Starting or resuming also requires game presence.
- Appeals show open or reviewing cases targeting the current Discord server. Review links open the associated Discord thread. Player lookup uses linked identities. Quick commands pass the username to the existing command endpoint after confirmation. Use Live Panel for commands requiring additional arguments.
- Live widgets poll every 30 seconds when enabled. Counters and charts describe matching entries in the returned feed. They do not reconstruct historical data beyond the source's retention window.
- The builder accepts a workspace document up to 1,500,000 serialized characters. It has no separate page count limit.

## Developer-built marketplace widgets

Developers define widgets in the server entrypoint of their module. Each declaration is a single Luau comment with a JSON object. Use stable IDs. Review the declaration and the events the module emits alongside the source code. Submit it through the normal module review flow.

```lua
-- @rolink-widget {"id":"sales","title":"Shop sales","source":"runtime","event":"store-sales","display":"table","columns":[{"field":"product","label":"Product"},{"field":"amount","label":"Coins"}]}
print("[widget:store-sales] " .. game:GetService("HttpService"):JSONEncode({product = "Helmet", amount = 15}))
```

Enable server runtime logging for custom events. The renderer reads matching messages from the server log stream. Event names are display filters, not authenticated proof of which script emitted a message. Avoid secrets and personal data. A module cannot run scripts in the browser, call arbitrary URLs or grant permissions.

Use up to 20 declarations per module and 1–10 columns per declaration. Optional fields include `description`, `filter` and the runtime-only `event`. Display modes include `table`, `bars` (first and last columns), `sum` (first column) and `count`. Supported feeds are listed in [the schema](lib/dashboardPages.ts) and at `/dashboard/creator/widgets`.

The product page lists the developer's widget titles and descriptions. The editor only offers definitions from published modules installed and enabled on that server. Removing, disabling or unpublishing the module hides its widgets. Restore the module or remove unavailable references before republishing the workspace.

## Discord sign-in

Set `NEXTAUTH_URL` to the main site origin and register that origin followed by `/api/auth/callback/discord` in Discord. Use the exact hostname, including `www` if configured. The dashboard sign-in button opens the main site, which starts Discord automatically. Discord returns to the main site, where NextAuth creates a secure session shared with the dashboard subdomain and redirects to the original page. Keep the OAuth client secret server-side.

For example, `club.rolink.cloud` can use `https://www.rolink.cloud/api/auth/callback/discord` and the shared `.rolink.cloud` session cookie. The Vercel testing site uses its own `.rolink.site` session and requires a separate registered callback for its main host.

## Community domains

Attach the hostname and TLS certificate at the hosting provider. In Settings → Dashboard, enter the hostname and publish the displayed TXT record. Verification requires a DNS lookup. The external root redirects to the configured Ro-Link subdomain for authentication and the workspace. Session cookies remain on Ro-Link domains. The domain tool does not provision hosting or TLS certificates.

## Verification

Run `npm run test:pages`, `npm run test:staff-shifts`, `npm run test:module-ide`, `npm run test:custom-modules`, `npm run test:dashboard-ui -- dashboard-pages.spec.ts premium.spec.ts`, `npm run typecheck`, `npm run lint` and `npm run build`. The isolated IDE browser checks use matching ephemeral AUTH_SECRET and PLAYWRIGHT_IDE_SECRET values. Tests use local PostgreSQL in PGlite and mocked service responses.
