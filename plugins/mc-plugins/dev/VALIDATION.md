# Validation — October 6, 2026 — Store 0.2.0

- 34 actual catalog-provider tests pass: install/update/cancel contracts, stale identity, host-status gating, exact media origin/id/digest, plus cache/paths/errors/byte verification.
- 10 modernization provider tests pass for Jellyfin, Steam, and the two offline examples. Existing GitHub Releases test passes.
- All ten source manifests pass the installed structural validator. Five new store manifests warn on minAppVersion/platforms because the old skill does not yet recognize the coordinated MC0.9.10 contract; Sterling's strict archive publication verifier accepts the fields.
- Five rebuilt actual archives plus five illustrated PNG icons pass the local Sterling publication workflow. Prepared versioned archives, media, exact hashes/sizes/permissions/compatibility are in catalog/review. No remote writes.
- Actual Sterling catalog/download/ZIP-inspector handlers and the MC provider round-trip the mc-plugins archive byte-for-byte. Wrong pins return409.
- Read-only live check now reads real v1 JSON and lists/previews/refreshes four existing production plugins. This is Node contract smoke, not native MC UI.
- MC0.9.10 native host APIs, bundled store discovery, image loading, and installation are owned by the delegated MC project chat; their result must be appended after completion. Do not infer completion from consumer mocks.
- Screenshots remain empty; require actual MC native captures with provenance. Real installation/update/cancellation/settings/vault persistence, native MiniViewer images, and Jellyfin/Steam client smoke remain pending.
- No new production deployment, commit, push, installed-plugin overwrite, or native MC release performed here. Existing RSS source/package changes predate this slice and are preserved.

Reproduce: node --test plugins/mc-plugins/dev/test.mjs scripts/store-provider.test.mjs; node plugins/mc-plugins/dev/integration.mjs; node plugins/mc-plugins/dev/live-smoke.mjs. Rebuild affected archives, node scripts/prepare-store-publication.mjs, then node ../sterling-site/scripts/plugin-publication.mjs validate catalog/store-publication.json --output catalog/review.


Delegated final automated evidence: MC1,096frontend tests/295native passed(one existing ignored), production build/TypeScript/lint0errors/14baselinewarnings; Sterling transactional/immutable/media fixture tests, Workers typecheck/Functionsbundle/sitebuild/focusedlint pass. See sibling project handoffs. Built-inmc-catalog integration passes actual copied provider delivery test. Native screenshots/liveinstallation/playback/restart smoke and new production rollout remain pending.
