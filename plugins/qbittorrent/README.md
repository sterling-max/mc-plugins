# qBittorrent Monitor Plugin

Monitor qBittorrent WebUI from Max Commander as a virtual filesystem.

## Folders

- `All`
- `Downloading`
- `Seeding`
- `Completed`
- `Paused`
- `Errored`
- `Categories`
- `Tags`

Torrent rows expose progress, state, ratio, speeds, ETA, save path, category, and tags.

Progress updates whenever the panel refreshes. For active monitoring, use the command palette:

- `qBittorrent: Start Live Refresh`
- `qBittorrent: Stop Live Refresh`

Live refresh invalidates the plugin cache and refreshes MC panels on the configured interval.

## Actions

Right-click a torrent item for:

- Resume
- Pause
- Force Start
- Recheck
- Open Save Folder
- View Metadata
- Delete Torrent
- Delete Torrent and Data

Delete actions call qBittorrent WebUI and should be treated as destructive.

## Configuration

Open `F9 -> Plugins -> qBittorrent Monitor -> Settings`.

- qBittorrent URL: defaults to `http://localhost:8080`
- Username/password: optional if WebUI auth is bypassed for localhost
- Auto cache seconds: short TTL used by folder reads
- Live refresh seconds: interval used by the command-palette live refresh command

## Notes

This plugin uses Max Commander's localhost HTTP bridge. It can call localhost WebUI services but cannot call arbitrary internet URLs through that bridge.

Progress is represented as both a percentage column and a compact ASCII bar so it remains readable in normal list view without custom panel rendering.
