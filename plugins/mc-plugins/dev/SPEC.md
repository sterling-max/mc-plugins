# MC Plugins 0.2.2 specification

## Purpose and boundaries
Readonly virtual filesystem for the official free plugin catalog. MC owns selection, filtering, viewers, thumbnails, consent, download/installation, settings, and dangerous actions. No account/Pro requirement. No arbitrary HTML or remote code evaluation.

## Paths and operations
Canonical scheme mc-plugins://. Root description rows retain stable plugin-ID identity. Categories group the same plugin identities. Download paths pin ID/version/SHA256; DOWNLOAD.md explains explicit F5 export. Enter previews Markdown. Install/Update are explicit primary item actions; stale displayed release identity is rejected.

readDir/getStat/readFile/getFolderSize follow the worker contract. Text readFile returns Markdown; package readFile returns bounded verified Uint8Array. Unknown paths, invalid encoding, separators and traversal fail explicitly. Direct package stat/read works without prior listing. Unknown folder sizes are0; recursive copy of catalog/category folders is unsupported.

## Catalog and resource contract
Optional released_at is an immutable publication UTC ISO timestamp, normalized into modified and extra.mc_plugins_released. Missing/invalid dates are blank, never epoch or refresh time. Released is a date custom column; Version remains a string custom column. Rows are returned newest first with unknown dates last; host-selected sorting and columns remain user-owned. Listing/stat/package/instructions dates agree.
Public schema_version1/revision/plugins envelope from HTTPS sterling.ltd/api/v1/plugins?product_id=max-commander. Flat identity/editorial fields plus nullable package{download_url,size_bytes,sha256}; min_app_version/platforms/permissions from verified package releases. Description/changelog64KiB each;500entries/1MiB envelope.
Packages use exact same-origin /api/v1/plugins/{id}/download with unique matching version/sha256 pins, no redirects/credentials. Bytes must match length and realSHA256;25MiB memory-export cap, no binary cache.
Media icon_url/screenshots[{url,caption}] use only same-plugin /api/v1/plugins/{id}/images/{lowercase64hex}, no query/fragment/credentials; up to8screenshots. Host independently bounds/caches image loads; worker places published screenshots in untrusted Markdown handled by MC. No fake screenshots.

## Installation API and lifecycle
New permission plugin.catalog. getCatalogPluginStatus({id,version,sha256}) returns id/version/installedVersion/state/compatible/reason/available/newPermissions. Only available compatible not-installed/update-available rows expose Install/Update.
installCatalogPlugin({id,version,sha256}) is direct-action only and returns {status:installed|cancelled,id,version}. The worker supplies no URL/path/bytes/permission grants/enabled flag. Host independently resolves immutable official release metadata, checks actual host version/platform, verifies downloaded bytes and archive, and presents normal consent. Cancel is normal; host errors reject.
Updates preserve settings/vault/enabled state; new enable choice explicit. Passive listing cannot install. Status cache500entries/5sec/concurrency6; refresh clears it. Metadata TTL30–120sec/default60, dedup/generation fencing;128 pinned export snapshots.

## Permissions
Exact manifest permissions: filesystem.read/network.http/network.fetch/files.execute/app.navigate/ui.dialog/commands.palette/shell.open/plugin.catalog. Dangerous operations described in README. Legacy public text fallback is bounded unauthenticated native bridge, never a general proxy.

## Compatibility / validation
Target minAppVersion0.9.10/platformswindows, forthcoming host release. Installed older skill warns on these fields until its bundled contract update. This is not a native certification.
34 actual-provider tests plus10 modernization tests; real Sterling catalog/download/immutable-release handlers and actual .mcx bytes round-trip with local adapters. Frozen release lookup survives mutable catalog edits. CLI review validates actual archives and icons before any remote writes.
Native install/update/cancel/persistence/preview/realclient smoke and screenshots remain pending. Host-owner test/build results must be recorded separately.
See README, dev/VALIDATION.md and ../../../docs/PLUGIN_STORE_IMPLEMENTATION.md for source ownership, prepared publication inputs, and rollout boundary.
