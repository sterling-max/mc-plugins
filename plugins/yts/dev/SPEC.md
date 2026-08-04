# YTS Filesystem Plugin Spec

Status: Draft
Package inclusion: Development-only. Keep this file under `plugins/yts/dev/` so it is not included by the current `.mcx` packer, which only archives direct files from `plugins/<plugin-id>/`.

## Goal

Expose YTS movie torrent discovery as a read-only Max Commander filesystem plugin.

The plugin should feel like a normal virtual filesystem:

- Browse top-level categories.
- Navigate paged result folders.
- See movie artwork in thumbnail/media views.
- Inspect metadata in F3/metadata actions.
- Add magnet links to qBittorrent or open/download torrent links.

## Plugin Identity

- ID: `yts`
- Name: `YTS`
- Scheme: `yts`
- Type: `filesystem`
- Preferred view mode: `thumbnails`
- Read-only: `true`

Expected packaged files:

- `plugins/yts/plugin.json`
- `plugins/yts/index.js`
- `plugins/yts/README.md`

Do not package:

- `plugins/yts/dev/SPEC.md`
- Any future files under `plugins/yts/dev/`

## Permissions

Required:

- `filesystem.read`
- `network.http`
- `network.localhost`
- `files.execute`
- `shell.open`
- `ui.dialog`
- `commands.palette`

Possible later:

- A host HTTP bridge permission, if qBittorrent rejects WebView/worker `fetch()` because of CORS, CSRF, or host-header restrictions.

## API Base

Primary API:

- `https://movies-api.accel.li/api/v2/`

User-requested documentation:

- `https://yts.torrentsbay.org/api`

Core endpoints:

- `list_movies.json`
- `movie_details.json`
- `movie_suggestions.json`
- `movie_parental_guides.json`

## Top-Level Tree

Initial categories:

- `Last Additions`
- `Last 4K`
- `Trending`

Recommended additions:

- `Genres`
- `Quality`
- `Minimum Rating`
- `Search`
- `Most Seeded`
- `Most Downloaded`

Initial route mapping:

- `yts://`
- `yts://last-additions@1`
- `yts://last-4k@1`
- `yts://trending@1`
- `yts://<category-id>@<page>/movie-<movie-id>`
- `yts://<category-id>@<page>/movie-<movie-id>/torrent-<hash>`
- `yts://suggestions-<movie-id>@1`

Use flattened category page roots such as `yts://most-seeded@1` instead of nested routes such as `yts://most-seeded/page/1`. Max Commander's generic parent-path resolver treats slash-separated plugin paths as real hierarchy; keeping a page as one root segment makes `..` deterministic.

## Category Queries

Last Additions:

- Endpoint: `list_movies.json`
- Params: `sort_by=date_added`, `order_by=desc`

Last 4K:

- Endpoint: `list_movies.json`
- Params: `quality=2160p`, `sort_by=date_added`, `order_by=desc`

Trending:

- Endpoint: `list_movies.json`
- Params: `sort_by=download_count`, `order_by=desc`
- Note: YTS does not document a dedicated "trending" endpoint. This is a derived category.

Most Seeded:

- Endpoint: `list_movies.json`
- Params: `sort_by=seeds`, `order_by=desc`

Search:

- Endpoint: `list_movies.json`
- Params: `query_term=<term>`
- UI model: plugin UI v2 exposes a compact `YTS: Search Movies` dialog with a title field, then navigates to `yts://search/<term>@1`. Paging continues through virtual `Next Page` and `Previous Page` folder items.
- Advanced/manual model: `Search Results` still opens `yts://search`; users may edit the path to `yts://search/<term>@<page>`.
- Edge behavior: malformed extra slash segments after `search/` are folded into the query text, so `yts://search/blade/runner` searches for `blade runner`.

## Paging

Use virtual filesystem items for paging.

Default page size: `50`, matching the YTS documented maximum.

For page 1:

- Movie entries
- `Next Page` when more results exist

For page > 1:

- `Previous Page`
- Movie entries
- `Next Page` when more results exist

Use YTS response fields:

- `movie_count`
- `limit`
- `page_number`

Next page exists when `page_number * limit < movie_count`.

Paths:

- `yts://last-additions@1`
- `yts://last-additions@2`
- `yts://last-4k@1`
- `yts://trending@1`

Paging items are folders:

- Name: `Previous Page`
- Name: `Next Page`
- `is_dir: true`
- `extra.sortPriority`: negative value so Max Commander pins paging entries directly after `..`

## Caching

The YTS API asks clients to cache where possible. Implement plugin-local in-memory caching.

Cache keys:

- Full endpoint plus sorted query parameters.

Recommended TTLs:

- List/category pages: 15 minutes
- Trending/most downloaded: 30 minutes
- Movie details: 24 hours
- Suggestions: 24 hours
- Parental guide: 24 hours

Recommended guardrails:

- Max entries: 200
- Trim oldest entries when over capacity
- Cache successful JSON only
- Do not cache failed network responses

Commands:

- `YTS: Clear Cache`
- `YTS: Refresh Current Category` if host context is available later

Config fields:

- `pageSize`, number, default `50`, min `1`, max `50`
- `cacheTtlMinutes`, number, default `15`
- `apiBaseUrl`, string, default `https://movies-api.accel.li/api/v2/`

## Item Model

Movie result item:

- `name`: `Title (Year)`
- `path`: `yts://<category-id>@<page>/movie-<movie-id>`
- `is_dir`: `true` if showing torrent variants as children
- `size`: best/primary torrent size in bytes if available, else `0`
- `modified`: `date_uploaded` or `date_uploaded_unix`
- `attributes`: quality summary, e.g. `2160p / 1080p`
- `extra.thumbnailUrl`: `medium_cover_image` or `large_cover_image`

Movie `extra` fields:

- `yts_id`
- `imdb_code`
- `slug`
- `url`
- `year`
- `rating`
- `runtime`
- `genres`
- `summary`
- `language`
- `mpa_rating`
- `yt_trailer_code`
- `background_image`
- `medium_cover_image`
- `large_cover_image`
- `torrents`

Torrent variant item:

- `name`: `<quality> <type> <video_codec> <size>`
- `path`: `yts://<category-id>@<page>/movie-<movie-id>/torrent-<hash>`
- `is_dir`: `false`
- `size`: parsed torrent byte size when available, else `0`
- `modified`: torrent `date_uploaded`
- `attributes`: `seeds/peers`
- `extra.magnetUrl`: constructed magnet URL
- `extra.torrentUrl`: API-provided torrent URL
- `extra.hash`: torrent hash

## Custom Columns

Recommended columns:

- `yts_year`
- `yts_rating`
- `yts_runtime`
- `yts_quality`
- `yts_codec`
- `yts_size`
- `yts_seeds`
- `yts_peers`
- `yts_genres`
- `yts_uploaded`

## Thumbnails

Use `extra.thumbnailUrl` directly. Max Commander thumbnail service already respects `item.extra.thumbnailUrl`.

Preferred image:

1. `large_cover_image`
2. `medium_cover_image`
3. `background_image`

The plugin should also implement `getThumbnail(path)` for movie and torrent paths when cached metadata is available.

## Metadata And Viewer Integration

`readFile(path)` should return JSON or Markdown-like plain text for:

- Movie details
- Torrent details
- Suggestions
- Parental guide

`getMetadata(path)` should return structured metadata where useful.

Context action:

- `View Metadata`: call `API.appAPI.showFileMetadata()` with a virtual text item when useful.

## Magnet Construction

YTS docs require constructing magnet links from torrent hash.

Format:

```text
magnet:?xt=urn:btih:<HASH>&dn=<encoded movie/torrent name>&tr=<encoded tracker>&tr=<encoded tracker>
```

Default trackers should come from the current YTS docs. Keep them centralized in one array.

## qBittorrent Integration

Config:

- `qbittorrentUrl`, default `http://localhost:8080`
- `qbittorrentUsername`, optional
- `qbittorrentPassword`, password, optional
- `qbittorrentCategory`, default `movies`
- `qbittorrentTags`, default `yts,max-commander`
- `qbittorrentSavePath`, optional
- `addPaused`, boolean, default `false`
- `sequentialDownload`, boolean, default `false`
- `firstLastPiecePriority`, boolean, default `false`

Preferred flow:

1. Login with `POST /api/v2/auth/login` through `API.appAPI.localHttpRequest()` if username/password are set.
2. Keep returned `SID` cookie in plugin memory.
3. Add magnet/torrent URL with `POST /api/v2/torrents/add` through `API.appAPI.localHttpRequest()`.
4. Fall back to opening the magnet URL externally if Web API add fails and fallback is enabled.

The localhost bridge avoids browser/WebView CORS and cookie limits while keeping the host permission restricted to local services.

## Item Actions

Movie items:

- `Open Details`
- `View Metadata`
- `Open YTS Page`
- `Related Movies`
- `Open Trailer` when `yt_trailer_code` exists

Torrent items:

- `Add Magnet to qBittorrent`
- `Open Magnet Link`
- `Download Torrent`
- `Copy Magnet Link` if a clipboard host API exists later
- `View Torrent Metadata`

Default execution:

- Movie folder: navigate into movie details/torrent variants.
- Torrent variant: add magnet to qBittorrent if configured; otherwise open magnet externally.

## Cannot Do Cleanly In MVP

- Guaranteed qBittorrent Web API calls until CORS/CSRF behavior is tested in the Tauri WebView worker.
- True save-as download flow for `.torrent` files without a host save dialog/download API.
- Dedicated search prompt UI in the file panel; search is currently path-based.
- Persistent disk cache without a plugin storage host API.

## DONE Criteria

- Plugin browses the initial three categories.
- Paging works with `Next Page` and `Previous Page`.
- API responses are cached.
- Movie thumbnails render in thumbnail/media view.
- Useful custom columns are exposed.
- F3/metadata view shows meaningful movie/torrent details.
- Torrent items expose magnet and torrent actions.
- qBittorrent add is attempted when configured.
- External magnet fallback works.
- README documents setup, qBittorrent caveat, and legal/user responsibility.
- No app or website changelog entry is added.
- Package created only after explicit DONE agreement.
