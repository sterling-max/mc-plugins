# YTS Plugin

Browse YTS movie torrents from Max Commander.

## Features

- Top-level categories:
  - Last Additions
  - Last 4K
  - Trending
  - Most Seeded
  - Search Results
- Paged result folders with `Next Page` and `Previous Page`.
- Poster thumbnails in thumbnail/media views.
- Custom columns for year, rating, runtime, quality, codec, size, seeds, peers, and genres.
- Movie folders expose torrent variants.
- Context actions for metadata, YTS pages, trailers, suggestions, magnet links, and torrent URLs.
- In-memory API caching to reduce YTS API traffic.

## Search

Use the command palette action `YTS: Search Movies`, or open the context action on `YTS > Search Results`.

The search dialog asks for the movie title. Results open on page 1; use the `Next Page` and `Previous Page` virtual folders for paging.

Search still resolves to normal filesystem paths, so results keep the same thumbnails, columns, paging, metadata, and torrent actions.

Advanced users can also edit the path directly:

- `yts://search/blade runner@1`
- `yts://search/interstellar`

If the edited path has extra slash segments, the plugin folds them into the search text instead of failing.

## qBittorrent

The plugin can try to add magnet links to qBittorrent WebUI at `http://localhost:8080`.

Configure these fields in `F9 -> Plugins -> YTS -> Settings`:

- qBittorrent URL
- Username and password, if your WebUI requires them
- Category
- Tags
- Save path
- Add paused
- Sequential download
- First/last piece priority

The plugin uses Max Commander's localhost HTTP bridge for qBittorrent WebUI calls. That avoids browser/WebView CORS limits while still restricting the plugin to localhost services. If direct add fails, the plugin falls back to opening the magnet link externally so Windows/qBittorrent can handle it.

## Caching

YTS asks API clients to cache responses where possible. This plugin keeps an in-memory cache:

- List/category pages: configurable TTL, default 15 minutes.
- Movie details and suggestions: 24 hours.
- Failed requests are not cached.

Use the command palette action `YTS: Clear Cache` to reset the cache.

## Notes

This plugin is a catalog and hand-off integration. It does not ship media, bypass access controls, or modify downloaded content. Use it only where you have the legal right to access the content in your jurisdiction.

## Packaging

The distributable package will be `plugins/packed/yts.mcx`.

Development-only notes live under `plugins/yts/dev/` and are intentionally not included by the current packer.
