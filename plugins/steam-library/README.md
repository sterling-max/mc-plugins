# Steam Library Plugin

Version: 0.1.4

Browse local Steam libraries from Max Commander.

## Features

- Shows installed games, tools, soundtracks, workshop content, and library drives.
- Uses Steam's local library metadata and cached artwork, preferring poster-style library art when available.
- Enter or double-click on a game launches it through Steam.
- Right-click a game for item actions:
  - Launch Game
  - Open Install Folder
  - Open in Steam Client
  - View Game Metadata
  - Browse Workshop Content

## Configuration

The plugin auto-detects common Windows Steam locations:

- `C:\Program Files (x86)\Steam`
- `C:\Program Files\Steam`

If Steam is installed elsewhere, set `Steam root path` in the plugin configuration.

The plugin is read-only. It does not modify Steam manifests, game files, updates, downloads, or Steam Cloud state.

## Packaging

The distributable package is `plugins/packed/steam-library.mcx`. Repack the plugin after changing `plugin.json`, `index.js`, or this README.


## Permissions
- `filesystem.read`: expose virtual Steam metadata.
- `local.fs.read`: inspect local Steam libraries and cached artwork.
- `files.execute`, `shell.open`: launch Steam or open scanned local folders on explicit action.
- `ui.dialog`: show game metadata through MC's viewer.

## Compatibility and limits
Target minimum MC 0.9.10, Windows; native Steam smoke is pending. Automated provider tests cover canonical shortcuts, scanned-target resolution, and metadata byte sizes. Game/tool/soundtrack classification uses local name heuristics. Workshop and library shortcuts open existing local folders through the OS. Metadata rows represent JSON metadata, not downloadable game content.

## Release 0.1.5
Bundle the required store icon and catalog metadata in one self-contained .mcx.

### Previous changes in 0.1.4
Explicit compatibility and permissions, canonical local shortcuts, missing-path errors, and accurate metadata-copy byte sizes. Steam not found now reports an actionable settings error.

## Release 0.1.6 — host security adaptation

Requires the forthcoming MC 0.9.10 host. Reject malformed and traversal virtual paths while preserving scanned native targets. Native in-app verification is pending.
