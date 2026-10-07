# Public plugin release candidates — 2026-10-07

Direct authorization verified in MC October 2026: release MC/web and all plugins except YTS. Pictures remain optional pending real captures from Max. No remote writes or premature publication were performed.

| Plugin | Version | Bytes | SHA-256 |
|---|---|---:|---|
| github-releases | 0.1.2 | 32970 | fb226c324cd130bf92195e7fa83b824541b879ab4da29d9a2e908355be291e5f |
| jellyfin | 2.1.3 | 34264 | b0cf52c959727c5d885bb5cb9b122be72a10d418679fa5d90d9f1759a3474bda |
| mc-plugins | 0.2.2 | 43388 | 24c73017545818a2f2a1422391ae4af7a1dceb58d0c07df3942e59b2d4aa2152 |
| qbittorrent | 0.1.3 | 31135 | 56557c848bd70cb489f76b322be5543d6c53896eb4189e7b2413ab7d11664584 |
| rss-manager | 0.2.10 | 36597 | 9a2b2106b9957993c3fa69c50dc8c8f5490d2564293729829d3113de1b88f443 |
| sample-fs | 1.1.1 | 28169 | 4cc9cc5f9d5a5a284b7c209f803e5dd76ae5ad3994bb5a4de6e300700c63c5ee |
| sample-tool | 1.1.1 | 33257 | d901d1cc41db3b57a7943198aa7ca46093ad883322e66a483f4c1cdcfe902f27 |
| steam-library | 0.1.6 | 35701 | 60eb89b0b096b80fad7cd43f88cd4a25d9e33cce63eebed01c897568efad366c |
| vault | 0.1.2 | 29765 | 4df63ff816b6475d18431b7cbbb37d5fafc581fb0be73263cd147823baaf9787 |

Nine actual archives pass strict source/archive checks and the Sterling local preflight. 89 automated tests plus GitHub standalone tests and actual local Sterling/provider integration pass. Release records and frozen review: catalog/public-release-inventory.json and catalog/review/validation.report.json. Source/manifest IDs and credential namespaces are unchanged. No screenshots invented.

qBittorrent 0.1.3 uses server-specific encrypted credentials; the explicit migration reads legacy settings, writes the vault, verifies exact readback, then clears only legacy credential fields and sets a non-secret usage flag. Write/readback failures leave config untouched; config-write failure keeps both copies. Password whitespace is preserved. Passive reads cannot migrate settings. The localhost-only endpoint excludes URL-embedded secrets. New unauthenticated localhost setups do not require Vault; authenticated ones require the built-in Vault unlocked, not the separate Vault plugin. Changing server URL requires credentials for that server. Native credential form/migration and real qBittorrent service remain unverified.

Publication owner: MC host chat coordinates readiness, exact native smoke and final handoff to Sterling before publishing. Artifacts target0.9.10; do not publish against currently released0.9.9. YTS is never in the generated public batch; its local source and package are preserved. Developer-source edits are local, no commit/push performed here.

## Exact-package native integration evidence — 2026-10-07

Cross-checked all nine current archive SHA-256/version values against the MC optimized0.9.10 portable smoke result. All match. Main-window native inspect/fingerprint stage/commit/finalize and production Worker loading/passive commands passed for all nine; samples returned offline listing/UI. Evidence: C:/Users/maxim/AppData/Local/Temp/mc-0910-release-smoke-1791398370197/smoke-result.json; host report S:/Code/mc/docs/reference/release_0_9_10.md, preparation commit c862a44. This supersedes the earlier generic exact-package smoke-pending statement. It does not establish service authentication/playback, interactive visuals/navigation or actual-account credential migration. Host owner retains those distinctions and coordinates CI/R2/web publication. Existing archives were verified without rebuilding or changing bytes. No remote publication performed.
