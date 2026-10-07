# Jellyfin

Browse a Jellyfin server as read-only folders in Max Commander. Explore libraries, series, seasons, and media metadata; choose **Play video** for direct video playback.

## Setup
1. Configure the server URL and optional user ID/username in plugin settings.
2. Configure and unlock MC's built-in Secret Vault in Settings > Security. The separate Vault plugin is not required.
3. Run **Jellyfin: Set API key** and save the server API key in the host-rendered form.
4. Browse `jellyfin://`.

If you save a key or choose Play while the built-in vault is locked, MC guides you to Security settings. Unlock it and retry; the plugin never asks for your vault master password.

Use HTTPS outside a trusted local network. The server must permit WebView requests (CORS). API keys are scoped to the configured server in Secret Vault; they are never stored in ordinary settings, virtual paths, item metadata, or logs. Existing plaintext config keys are not used; re-enter the key through the vault form. After a successful vault save, the old plaintext setting is cleared.

## Permissions
- `filesystem.read`: browse virtual media folders.
- `network.http`: read the configured server API and thumbnails.
- `secure.vault`: store and load this server's API key.
- `plugin.config.write`: clear an obsolete plaintext API-key setting after a successful vault save.
- `commands.palette`, `ui.dialog`: open the credential form.
- `files.execute`, `media.openVideoPlayer`: explicitly play a selected video.

Authenticated thumbnails are fetched with a header and returned as bounded image data. A credential-bearing stream URL is given to MC's player only after a direct Play action; do not share player URLs.

API requests use the MediaBrowser Authorization header; direct player URLs use the supported ApiKey query parameter. The legacy X-Emby-Token/api_key forms are not required. This follows [Jellyfin's current authentication source](https://github.com/jellyfin/jellyfin/blob/master/Jellyfin.Server.Implementations/Security/AuthorizationContext.cs).

## Limits and compatibility
Requires the forthcoming MC 0.9.10 release. This is a target minimum, not a confirmed native smoke result. Automated worker-contract tests cover configuration, authentication, canonical paths, errors, and credential boundaries. Real-server/native playback remains unverified.

Read-only; no upload, delete, audio playback, transcoding management, or media file copying. A folder is capped at 500 items and JSON at 2 MiB; oversized folders produce an explicit error. Thumbnails are capped at 512 KiB, requests at 15 seconds. MC codec support and server access determine playback success. Configuration changes restart the provider.

## Release 2.1.2
Bundle the required store icon and catalog metadata in one self-contained .mcx.

### Previous changes in 2.1.1
Declare the host-required `ui.dashboard` permission for the API key form, fixing installation rejection. This permission enables the plugin form; credentials still use MC's built-in Secret Vault.

### Previous changes in 2.1.0
Modern explicit permissions and compatibility metadata; canonical paths and correct stat shape; persisted non-secret settings; vault credentials; bounded requests and explicit failures; no token-bearing listing metadata.

## Release 2.1.3 — host security adaptation

Requires the forthcoming MC 0.9.10 host. Declare app.navigate for refresh and network.localhost for local servers; retain existing vault keys and settings. Native in-app verification is pending.
