# Steam Library Plugin

Version: 0.1.3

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
