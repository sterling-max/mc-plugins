# qBittorrent Monitor Plugin Spec

Status: Draft implemented
Package inclusion: Development-only. Keep this file under `plugins/qbittorrent/dev/` so it is not included by the current `.mcx` packer, which only archives direct files from `plugins/<plugin-id>/`.

## Goal

Expose qBittorrent WebUI as a Max Commander virtual filesystem for monitoring and controlled torrent actions.

## Plugin Identity

- ID: `qbittorrent`
- Name: `qBittorrent Monitor`
- Scheme: `qbit`
- Type: `filesystem`
- Preferred view mode: `normal`
- Read-only VFS: `true`

## Permissions

- `filesystem.read`
- `network.localhost`
- `files.execute`
- `shell.open`
- `ui.dialog`
- `commands.palette`
- `app.navigate`
- `background.task`

## Host API Dependency

Uses:

```javascript
API.appAPI.localHttpRequest({
  method: 'GET',
  url: 'http://localhost:8080/api/v2/torrents/info',
  headers: { Cookie: 'SID=...' },
  body: 'x-www-form-urlencoded body when needed',
  timeoutMs: 15000
})
```

The host bridge is localhost-only and exists to avoid WebView CORS/auth restrictions when talking to local apps such as qBittorrent.

## Tree

```text
qbit://
  All
  Downloading
  Seeding
  Completed
  Paused
  Errored
  Categories
  Tags
```

Category and tag folders:

```text
qbit://categories
qbit://category/<name>
qbit://tags
qbit://tag/<name>
```

Torrent items:

```text
qbit://torrent-<hash>
```

## Columns

- Progress percent
- ASCII progress bar
- State
- Ratio
- Download speed
- Upload speed
- ETA
- Category
- Tags

Progress bar format:

```text
[#####-------]
```

Reasoning: this works in existing MC list columns without custom panel rendering.

## Actions

Torrent item actions:

- Resume
- Pause
- Force Start
- Recheck
- Open Save Folder
- View Metadata
- Delete Torrent, only when configured
- Delete Torrent and Data, only when configured

For qBittorrent API version drift, start/stop actions try the qBittorrent 5 endpoint first and fall back to older resume/pause endpoints.

## Live Progress Strategy

The filesystem provider itself is pull-based: progress updates when MC refreshes the folder.

To support active monitoring without hidden polling, the plugin exposes command palette commands:

- `qBittorrent: Start Live Refresh`
- `qBittorrent: Stop Live Refresh`

Live refresh clears the plugin cache and requests a panel refresh on the configured interval.

Default interval: 5 seconds.
Minimum interval: 2 seconds.

## Configuration

- `qbittorrentUrl`, default `http://localhost:8080`
- `qbittorrentUsername`
- `qbittorrentPassword`
- `cacheSeconds`, default `2`
- `liveRefreshSeconds`, default `5`
- `confirmDestructive`, default `false`

## DONE Criteria

- Root folders load.
- Torrent lists load by filter/category/tag.
- Progress columns render.
- Metadata view works.
- Pause/resume/recheck/force-start calls are available.
- Destructive delete actions are hidden unless explicitly enabled.
- Live refresh is opt-in.
- No app/website changelog entry.
