# Jellyfin distribution verification — 2026-10-11

The public release is already correct; no replacement or additional publication is needed.

- Catalog: https://sterling.ltd/api/v1/plugins?product_id=max-commander
- Release: 2.1.3, released_at 2026-10-08T07:27:41.762Z, minimum MC0.9.10.
- Exact public package: https://sterling.ltd/api/v1/plugins/jellyfin/download?version=2.1.3&sha256=b0cf52c959727c5d885bb5cb9b122be72a10d418679fa5d90d9f1759a3474bda
- Downloaded bytes: 34264. Computed SHA-256: b0cf52c959727c5d885bb5cb9b122be72a10d418679fa5d90d9f1759a3474bda. Download completed without redirect.
- Inspected actual archive plugin.json: version2.1.3 explicitly declares app.navigate and network.localhost. Actual index.js calls API.appAPI.refresh(). Strict official archive validation passes.

The reported MC development-folder manifest was stale2.1.1 and omitted those permissions. MC owner synchronized only its ignored development manifest to canonical2.1.3 before this verification. Public catalog metadata and downloaded archive agree; installation/update from the published package delivers the corrected manifest. End-to-end installation in Max's app and real-server playback were not tested here.

## Development synchronization ownership

MC Plugins owns canonical plugin source and release packages. An ignored MC runtime installation is not source of truth. Install the existing2.1.3 archive through normal host permission review, or deliberately synchronize the canonical manifest/source/assets for a development fixture. Recreate the Worker by restarting or disable/re-enable as appropriate. Keep configuration, granted-permission review and vault namespaces intact; do not bypass host enforcement or reset secrets. Do not rebuild immutable2.1.3 bytes to fix a stale local copy.

## Author-kit discrepancy

The current MC repository validator contains an explicit refresh->app.navigate check. A temporary source fixture with that permission removed fails validation as expected. The currently installed Codex skill validator does not contain this refresh check. Earlier successful validation of the stale manifest is not release evidence. This kit distribution/synchronization discrepancy was handed back to MC, which owns the kit and host; no MC code or installed kit was modified by this verification.
