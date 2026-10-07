# Canonical plugin security adaptation — 2026-10-07

Targets MC's local host commit 26a1c05da56d690b3563cd44a056f49b64b60874 and forthcoming 0.9.10. All ten manifests now declare that minimum. Seven plugins changed; three already comply. Existing pre-adaptation store work and RSS changes were preserved.

| Plugin | Version before → prepared | Result |
|---|---|---|
| github-releases | 0.1.0 → 0.1.1 | Validated browser asset handoff; blocked binary redirects; path validation. |
| jellyfin | 2.1.2 → 2.1.3 | Added app.navigate and network.localhost. |
| mc-plugins | 0.2.2 → 0.2.2 | Unchanged; current install/preview/media contract passes. |
| qbittorrent | 0.1.0 → 0.1.1 | Validated own-scheme paths; current local bridge/tasks retained. |
| rss-manager | 0.2.8 → 0.2.9 | Passive previews; explicit read-state saves; safe images and network.http. |
| sample-fs | 1.1.1 → 1.1.1 | Unchanged; offline provider and bitmap thumbnails comply. |
| sample-tool | 1.1.1 → 1.1.1 | Unchanged; explicit dialog/progress APIs comply. |
| steam-library | 0.1.5 → 0.1.6 | Validated paths; existing native read and direct shell permissions retained. |
| vault | 0.1.0 → 0.1.1 | Previous secrets/notes removed from passive metadata and previews. |
| yts | 0.1.0 → 0.1.1 | Validated paths/API origin; no cookies/redirects; removed endpoint logging. |

## Verification completed

- 85 Node tests pass: 37 security-contract tests, 11 store-provider tests, 37 catalog tests. Separate GitHub provider suite passes.
- The security suite executes canonical source against actual current MC permission/network policies and isolated i18n resources. Direct-action bookkeeping uses an adapter; it is not the production Worker or native app.
- Allowed/denied host method checks cover every statically referenced API across all ten; own-scheme/traversal reads and passive discovery are exercised. Specific regressions cover RSS config/clipboard/images, Vault secret history, GitHub browser handoff, Jellyfin localhost/playback, Steam native/shell authority, and translation replacement/lazy load/disable/re-enable.
- All ten source directories validate and ordinary .mcx packages were rebuilt with the repository-owned author kit. Five existing official candidates also pass strict source and actual archive validation: Jellyfin, Steam, samples, catalog.
- Local Sterling publication preflight passes all five archive-only inputs; actual local handler/provider/package integration passes. No production endpoint or remote installation is involved.
- Exact archive sizes and SHA-256 digests: ../catalog/security-package-inventory.json. Rebuilt ZIP timestamps can change hashes even for unchanged sources; these are unpublished candidates, not replacements for any published immutable release.

## User-visible behavior

RSS previews no longer mark articles read: use Mark as read/unread. GitHub release notes remain previewable; binary copying reports UNSUPPORTED_DOWNLOAD and Download in browser opens the verified public GitHub URL. Vault preview/metadata omit notes, which can hold previous secrets; direct Edit still provides existing notes/history. Plugin IDs, vault keys, persisted settings and stored records retain their existing identities. This slice does not relocate credentials.

## Native checks still pending

Install each package in the target MC host; navigate two levels and back; verify list/columns/bitmap thumbnails, settings/dialogs, each item/palette action, denied/passive behavior, clipboard once per action, progress completion and disable/re-enable/restart. Check real Jellyfin authenticated playback and artwork, Steam artwork/launch/folders, qBittorrent/YTS real services and background lifecycle, RSS MiniViewer/detached previews, Vault direct Edit/copy, catalog install/cancel and both offline samples. Detached viewers must use MC's main-owned read broker; no plugin Worker/config/vault is created in the viewer. These physical checks have not been performed here.

Follow-up: GitHub, qBittorrent, RSS, Vault and YTS now include catalog.json, packaged README and original 512×512 PNG icons. Their versions are 0.1.2, 0.1.2, 0.2.10, 0.1.2 and 0.1.2 respectively. All ten official candidates pass strict package/publication preflight. This supersedes the five-only packaging status above. No fabricated screenshots were added. qBittorrent/YTS optional config credentials still require modernization before release; native checks remain pending.

## Release boundary

Local preparation only. No commit, push, external publication, website deployment, installed-kit update or performance refactor. Release after MC 0.9.10 ships, native smoke succeeds and Max authorizes publication. MC owns host enforcement; MC Plugins owns these canonical sources and packages.

## Exact-package native integration evidence — 2026-10-07

Cross-checked all nine current archive SHA-256/version values against the MC optimized0.9.10 portable smoke result. All match. Main-window native inspect/fingerprint stage/commit/finalize and production Worker loading/passive commands passed for all nine; samples returned offline listing/UI. Evidence: C:/Users/maxim/AppData/Local/Temp/mc-0910-release-smoke-1791398370197/smoke-result.json; host report S:/Code/mc/docs/reference/release_0_9_10.md, preparation commit c862a44. This supersedes the earlier generic exact-package smoke-pending statement. It does not establish service authentication/playback, interactive visuals/navigation or actual-account credential migration. Host owner retains those distinctions and coordinates CI/R2/web publication. Existing archives were verified without rebuilding or changing bytes. No remote publication performed.
