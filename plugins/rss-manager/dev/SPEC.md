# RSS Manager Spec

## Goal

Make RSS a first-class Max Commander reading workflow: no JSON authoring, explicit source discovery, durable read state, and readable internal previews.

## Host API dependency

Requires the current local MC API slice providing `plugin.config.write` / `API.appAPI.updateConfig(patch)`, `clipboard.read` / `API.appAPI.readClipboardText()`, and `network.fetch` / `API.appAPI.networkFetch({ url, accept })`. The package declares each permission explicitly. MC owns the honest request identity for bounded public fetches; the plugin cannot supply a User-Agent or any arbitrary headers.

`networkFetch` is the only external-reader transport: it accepts public HTTP(S) GET requests, follows only safe public redirects, has host-enforced time/redirect/body limits, and exposes no credentials or arbitrary headers. The plugin does not use worker fetch() for article/feed reads; network.http permits public image thumbnails.

## UX

- Dashboard is the source manager: add, detect from clipboard, edit, remove, and navigate.
- A pasted publisher page is checked for RSS/Atom alternate links; a direct feed is validated.
- The list exposes `rss_read`, `rss_published`, `rss_feed`, and `rss_category` custom columns.
- Articles are stable `.md` virtual files. `readFile()` returns safe Markdown (no publisher HTML) for MC's internal viewer, preserving headings, paragraphs, lists, links, emphasis, public images, and linked images; previewing never writes config. Explicit Mark as read/unread actions await durable updateConfig() within the active host action.
- Feed folders prefer institutional artwork (`itunes:image`, Atom `logo`, or RSS `channel/image`) even when its declared dimensions are small; when absent they use the latest item’s primary image (`media:content` before thumbnails), then favicon fallback. Article files expose their own media/enclosure/content images through `extra.thumbnailUrl` for MC thumbnail mode.

## State and security

Feeds and the last 2,000 read IDs are non-secret, bounded configuration owned by this plugin. The plugin never polls the clipboard, uses Secure Vault, executes arbitrary code, or renders publisher HTML. Reader extraction strips non-content sections and returns text/Markdown only.
The `files.execute` permission is limited to explicit article actions; opening an item never performs a destructive operation.

## Network limits

The host bounds each external read to 15 seconds, five redirects, and 1.5 MiB. The plugin imposes a 512 KiB parsing limit for feeds; article extraction is bounded by the host 1.5 MiB limit. A `403` remains a publisher refusal and a `429` is surfaced as a retry-later rate limit; neither implies the user needs to change credentials. Failure to extract an article falls back to RSS/Atom content rather than blocking the reader.

## Test plan

Static validation, source syntax check, package inspection, and manual host smoke: add direct feed, add website-discovered feed, denied/invalid clipboard, duplicate URL, edit/delete, restart persistence, read/unread column/action, direct article preview, reader fallback, timeout, and over-size body.

## Deferred

OPML, authenticated feeds, scheduler/background refresh, offline archive, generic local full-text indexing, server-side fetch, deduplication across feeds, and AI summary features require separately designed MC contracts.
