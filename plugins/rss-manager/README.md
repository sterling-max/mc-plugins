# RSS Manager

RSS Manager is a native Max Commander reading workflow: add sources from a host-rendered form, detect copied links, keep a durable read/unread state, and open articles in the internal viewer.

> Requires the local MC development host containing the plugin API slice in commit `17119ff`: `clipboard.read`, `plugin.config.write`, and `network.fetch`. It is not compatible with hosts that lack these APIs.

## Use it

1. Open **Tools → RSS Manager**.
2. Select **Add feed** and paste either a direct RSS/Atom URL or a publisher website. The plugin validates it, detects an advertised feed when appropriate, and completes its name/category.
3. Alternatively copy a publisher URL and select **Detect from clipboard**. Clipboard access happens only for that explicit action.
4. Browse `rss://unread`, `rss://all`, individual feeds, or categories. The **Read** column is durable across restarts.
5. Open an article `.md` file with Quick View/F3. RSS Manager fetches a bounded publisher page, converts safe publisher content to Markdown (headings, paragraphs, lists, links, emphasis, images, and linked images), and falls back to feed content when a publisher blocks article access. Opening it marks the article as read after the viewer receives the text.
6. Switch MC to thumbnail view: **Feeds** prefers institutional artwork (`itunes:image`, Atom `logo`, or RSS `channel/image`) even when the publisher declares it small; it then uses the latest presentation image and finally a secure site favicon. Article folders show their own published images.

## Permissions

- `filesystem.read`: exposes virtual feed folders and article files.
- `network.fetch`: validates feeds and reads public RSS, Atom, and article pages through MC's bounded native fetch bridge, avoiding WebView CORS failures.
- `plugin.config.write`: saves non-secret feeds and reading state in the plugin's own configuration.
- `clipboard.read`: reads a copied URL only after **Detect from clipboard** is invoked.
- `clipboard.write`: copies an article URL after an explicit action.
- `files.execute`: enables explicit article context actions (mark read/unread, open original, and copy URL).
- `shell.open`: opens the original publisher page after an explicit action.
- `ui.dashboard`, `ui.dialog`, `app.navigate`, `commands.palette`: native MC forms, dashboard, navigation, and commands.

## Data and limits

No credentials are used. Feed definitions and the last 2,000 read article IDs are ordinary plugin configuration, not Secret Vault data. Feed XML is cached in memory. The host bounds every public read to 15 seconds, five redirects, and 1.5 MiB; feeds are additionally capped to 512 KiB before parsing.

## Limitations

RSS and article reads are public HTTP(S) GET requests only. The host rejects private/local targets, credentials, arbitrary headers, unsafe redirects, failures, and oversized responses. There is no OPML import/export, scheduler, offline archive, authenticated feed support, generic full-text index, or AI summarization yet.

## Packaging

```powershell
node C:\Users\maxim\.codex\skills\max-commander-plugin-author\scripts\validate-plugin.mjs plugins/rss-manager
powershell -NoProfile -ExecutionPolicy Bypass -File C:\Users\maxim\.codex\skills\max-commander-plugin-author\scripts\pack-mcx.ps1 -PluginDirectory plugins/rss-manager
```
