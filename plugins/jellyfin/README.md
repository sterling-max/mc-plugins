# Jellyfin Plugin for Max Commander

A sample plugin that integrates Jellyfin media server into Max Commander using the `jellyfin:` scheme.

## Features
- Browse libraries, series, seasons, and movies as folders.
- View thumbnails for media items.
- Stream media directly through `extra.streamUrl` and the internal video player.
- Register a command palette action to clear the plugin cache.

## Configuration
This plugin requires settings in the Plugin Manager:
```json
{
  "serverUrl": "http://localhost:8096",
  "apiKey": "YOUR_API_KEY",
  "userId": "optional_user_id" 
}
```

## Manifest Notes
- Declares `filesystem.read` for panel browsing.
- Declares `commands.palette` for the cache refresh command.
- Declares `files.execute` because double-clicking playable items is handled by the plugin.
- Declares `media.openVideoPlayer` for internal playback.
- Declares `network.http` because Jellyfin is queried with worker `fetch()`.
- Uses `preferredViewMode: "thumbnails"` for poster-heavy folders.

## How it works
1. **Root**: Lists all User Views (Libraries).
2. **Browsing**: Navigates the item hierarchy (Folder -> Series -> Season -> Episode).
3. **Playback**: Double-clicking a file item opens the stream URL in the system or internal player.
