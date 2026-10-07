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
- Credentials: run **qBittorrent: Credentials**; credentials are stored in MC’s built-in Secret Vault. Authentication bypass requires no Vault.
- Auto cache seconds: short TTL used by folder reads
- Live refresh seconds: interval used by the command-palette live refresh command

## Notes

This plugin uses Max Commander's localhost HTTP bridge. It can call localhost WebUI services but cannot call arbitrary internet URLs through that bridge.

Progress is represented as both a percentage column and a compact ASCII bar so it remains readable in normal list view without custom panel rendering.

## Release 0.1.1 — host security adaptation

Requires the forthcoming MC 0.9.10 host. Reject foreign, malformed and traversal paths; target the hardened host without changing settings or background task ownership. Native in-app verification is pending.

## Release 0.1.2 — complete catalog package

Bundle the complete catalog presentation and original icon; declare README. Provider behavior and existing settings are unchanged. Optional screenshots are omitted until captured in the actual app.

Validate and package with the Plugin Author kit using `--official-release` and `-OfficialRelease`. Output: `qbittorrent-0.1.2-store.mcx`. Submit this single archive; no separate image or metadata upload is needed.

### Credential storage and migration

Run **qBittorrent: Credentials** after configuring and unlocking the built-in Secret Vault. No separate Vault plugin is needed. Passwords are never prefilled. Existing settings are preserved until you select **Migrate existing credentials**, encrypted Store succeeds and Load verifies the exact saved record, then updateConfig clears the two legacy fields. A config failure retains both the verified encrypted copy and original settings for retry. Keys are server-specific inside the unchanged qbittorrent namespace.

## Release 0.1.3

Verified explicit Vault migration, credential-free localhost endpoint validation and exact password preservation. Added secure.vault, plugin.config.write and ui.dashboard for the native credentials form. Public candidate: `qbittorrent-0.1.3-store.mcx`. Real-service/native smoke is pending.
