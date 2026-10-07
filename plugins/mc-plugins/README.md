# MC Plugins

Discover official Max Commander plugins inside an MC panel. MiniViewer shows descriptions, setup, permissions, and published screenshots; catalog icons appear as thumbnails.

Plugin installation and use are free. No Pro license or Sterling account is required.

## Browse and install
Open the catalog from the host's Plugins settings or Command Palette. The host integration bundles this provider so manual store installation is unnecessary once the updated MC release is installed. You can also import this .mcx yourself.

Select a plugin, inspect its description, and choose **Install…** or **Update…** in its item actions. MC independently checks the official release, compatibility, bytes, and permissions, then presents its normal installation review. Updates retain settings and enabled/disabled state. Cancel leaves installation unchanged. Enter opens the description; it never silently installs.

Status labels distinguish not installed, installed, update available, newer installed, incompatible, and unavailable. Missing verified packages remain readable. Categories and native panel filtering narrow the catalog. Refresh catalog reloads metadata and installation status; Browse catalog stays palette-only.

## Optional package export
Choose **Download package…**, then F5-copy the virtual .mcx to a local folder. The provider verifies byte size and SHA-256 before returning bytes. Open the copied file to use the normal local installer. This secondary copy flow uses up to 25 MiB memory; host installation uses its separate bounded native download path.

Preview DOWNLOAD.md for copy instructions. Close MiniViewer when selecting a binary package for copying; binary previews are unsupported.

## Permissions
- `filesystem.read`: browse descriptions and optional package export.
- `network.http`: public catalog and optional package export, bounded and without credentials/redirects.
- `network.fetch`: bounded public legacy text fallback on older catalog deployments.
- `plugin.catalog`: ask MC for installation state and request host-reviewed catalog installation.
- `files.execute`: handle selected item actions; Enter opens a description.
- `app.navigate`: open catalog/category/package paths.
- `ui.dialog`: open the existing Markdown viewer.
- `commands.palette`: Browse catalog and Refresh catalog.
- `shell.open`: open the official website on explicit request.

No direct filesystem writes, local reads, vault, clipboard, or silent installation authority. The installer accepts only release ID/version/SHA256; URLs, archive bytes, permissions, and enabled state cannot be supplied by the plugin.

## Bounds and compatibility
Target minimum MC **0.9.10**, Windows; that host release is not yet shipped. Native smoke remains pending. Status requires the new host APIs. Images must be same-plugin HTTPS Sterling immutable image gateway URLs, no query, fragment, credentials, or redirects; at most eight screenshots. The host owns safe lazy image loading/cache.

Metadata: 500 entries, 1 MiB response, 30–120 second TTL (default60), 128 pinned package snapshots. Installation status: five-second bounded cache and at most six concurrent checks. Settings changes restart the provider. No unattended updates/uninstall, publisher account, ratings, or arbitrary external package sources.

## Validation and packaging
Run `node --test plugins/mc-plugins/dev/test.mjs` and `node --test scripts/store-provider.test.mjs`.
Validate and package using the Max Commander Plugin Author skill scripts in official-release mode. Default output is `plugins/packed/mc-plugins-<version>-store.mcx`; it includes plugin.json, index.js, README.md, catalog.json and the declared PNG media. Developers submit this one archive; see the official package contract in this repository's docs/OFFICIAL_PLUGIN_PACKAGE.md.
The optional local integration script exercises Sterling's actual handlers with local D1/R2 adapters and real archive bytes. It does not deploy or install.

## Release 0.2.2
Bundle the required store icon and catalog metadata in one self-contained .mcx.

### Previous changes in 0.2.1
Use real release timestamps for Date and the typed Released column, alongside Version and Status. Missing or invalid publication dates remain blank; catalog rows are returned newest first. Column values follow the same provider contract as RSS Manager. MC retains the user's selected columns and sorting.

### Previous changes in 0.2.0
Host-reviewed Install/Update actions, installed-state column, compatibility gating, immutable image URLs, rich screenshot descriptions, explicit target compatibility, and plugin.catalog permission.
