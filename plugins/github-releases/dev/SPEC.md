# GitHub Releases Plugin Specification

## Goal

Expose configured public GitHub repositories, releases, release notes, and release assets as a minimal read-only Max Commander filesystem.

## Contract baseline

- Max Commander Plugin Author kit: current repository-owned security contract
- Max Commander plugin contract target: `0.9.10`
- In-app smoke test: pending

## External system

The plugin uses GitHub's unauthenticated REST endpoints:

- `GET /repos/{owner}/{repo}/releases`
- `GET /repos/{owner}/{repo}/releases/{release_id}`
- `GET /repos/{owner}/{repo}/releases/assets/{asset_id}`

All Worker requests use the GitHub JSON media type, omit cookies, and reject redirects. Requests have provider-owned timeouts and explicit error mapping.

## Path model

```text
github-releases://
github-releases://{owner}/{repo}
github-releases://{owner}/{repo}/releases@{page}
github-releases://{owner}/{repo}/release/{release-id}
github-releases://{owner}/{repo}/release/{release-id}/notes
github-releases://{owner}/{repo}/release/{release-id}/asset/{asset-id}--{encoded-name}
```

The root directly presents curated repositories even though canonical repository paths retain separate owner and repository components. GitHub numeric IDs provide stable release and asset identity; display names may change without changing identity.

## Manifest

- ID and scheme: `github-releases`
- Type: `filesystem`
- Version: `0.1.1`
- Plugin UI version: `2`

## Permissions

- `filesystem.read`: required by the virtual filesystem.
- `network.http`: required for public GitHub API and asset requests.

- `files.execute` and `shell.open`: explicit verified Download in browser action.

No authentication, write, clipboard, local filesystem, or background-task permissions are requested.

## Capabilities

- Read-only: yes
- Streaming: no
- Preferred view: normal

## Configuration

- `repositories`: comma-, semicolon-, or newline-separated public `owner/repository` entries.
- `pageSize`: clamped to 1-100; default 30.
- `cacheTtlSeconds`: clamped to 30-120 seconds; default 60 seconds.

Schema defaults are repeated in runtime code because settings defaults are not injected into the provider configuration snapshot.

## Operations

- Root listing: local configuration only.
- Repository listing: synthetic `Releases` directory.
- Releases listing: paginated GitHub API request with synthetic previous/next directories.
- Release listing: generated release-notes file plus GitHub assets.
- Release-notes read: UTF-8 Markdown string.
- Asset read: UNSUPPORTED_DOWNLOAD; explicit actions open a verified GitHub browser URL.
- Folder size: calculated only for a release whose asset list is already cheaply available; otherwise zero.

## Caching

Metadata responses use a maximum 100-entry provider-local LRU-style cache with a configurable 30-120 second TTL. Binary asset bodies are never cached.

## Errors

- `404` maps to `[NOT_FOUND]`.
- `401/403` maps to `[AUTH_REQUIRED]` unless rate-limit headers prove exhaustion.
- Exhausted anonymous quota maps to `[RATE_LIMITED]` with reset time when available.
- Abort maps to `[NETWORK_TIMEOUT]`.
- Other fetch failures map to `[NETWORK_OFFLINE]`.
- Malformed responses map to `[REMOTE_INVALID]`.
- Directory/file misuse and invalid paths use explicit local error codes.

## Security

- No credentials, cookies, authorization headers, or secrets exist in v1.
- Configured repository values are validated as owner/repository pairs.
- Canonical paths encode externally supplied components and contain no sensitive data.
- The provider is strictly read-only.
- Binary readFile is unsupported; direct Download in browser re-fetches and verifies the public GitHub asset URL before shell handoff.

## Validation plan

1. Run `dev/test.mjs` for provider construction, root configuration, path parsing, stable ID encoding, pagination decisions, cache behavior, and HTTP error mapping.
2. Run the skill's `validate-plugin.mjs` against this folder.
3. Package with the skill's `pack-mcx.ps1`.
4. Confirm the archive contains only `plugin.json`, `index.js`, and `README.md`.
5. In Max Commander `0.9.10` or newer, browse two public repositories and at least two release pages.
6. Preview `RELEASE_NOTES.md`.
7. Choose Download in browser for an asset; confirm passive preview/copy reports UNSUPPORTED_DOWNLOAD.
8. Verify rate-limit, invalid-repository, offline, and CORS failure messages.

## Deferred scenarios

- Fine-grained PAT and OAuth device-flow authentication.
- Private repositories and enterprise GitHub hosts.
- Source archive exposure.
- Background downloads, progress, cancellation, resume, and streaming.
- Automatic discovery/import of repositories accessible to an account.

