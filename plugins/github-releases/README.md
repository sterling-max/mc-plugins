# GitHub Releases

Browse public GitHub releases and their downloadable assets as a read-only Max Commander filesystem.

The filesystem root contains the configured repositories. Each repository contains paginated releases; every release contains generated `RELEASE_NOTES.md` content and its published assets.

## Setup

1. Install the current `github-releases-<version>-store.mcx` and enable the plugin.
2. Open the plugin settings.
3. Enter public repositories as comma-separated `owner/repository` values.
4. Browse `github-releases://`.

The default repository is `sterling-max/max-commander`.

## Settings

- **Public repositories:** comma-separated `owner/repository` values.
- **Releases per page:** GitHub releases requested per page, constrained to 1-100.
- **API cache duration:** bounded release metadata cache, constrained to 30-120 seconds.

## Permissions

- `filesystem.read`: exposes releases, release notes, and assets through a virtual filesystem.
- `network.http`: calls the public GitHub REST API with cookies omitted and redirects rejected. Browser-worker CORS rules still apply.

- `files.execute`: exposes the explicit Download in browser action.
- `shell.open`: opens a verified public GitHub release asset URL after that action.

The plugin does not authenticate to GitHub.

## Path model

```text
github-releases://
  owner/repository
    Releases
      v1.0.0
        RELEASE_NOTES.md
        application.zip
```

Displayed names remain human-readable while canonical paths use stable GitHub release and asset IDs.

## Validation and packaging

Validate and package with the Max Commander Plugin Author skill tools. Expected package output:

```text
plugins/packed/github-releases-0.1.2-store.mcx
```

## Compatibility

- Validated with the repository-owned Max Commander Plugin Author kit.
- Targets the Max Commander `0.9.10` plugin contract.
- Static validation and isolated provider tests are included; an in-app smoke test is still required in the target Max Commander build.

## Known limitations

- Public repositories only; private repositories and authenticated rate limits are deferred to v2.
- GitHub's anonymous API rate limit applies.
- Draft releases are not available anonymously.
- Binary assets cannot be read or copied through this provider. Select **Download in browser** to use the browser’s download flow.
- Release source archives are not exposed in v1.
- GitHub binary downloads redirect to a CDN; MC’s Worker policy rejects redirects. The browser owns this download outside the virtual filesystem.
- No host streaming, background progress, retry queue, or resumable download support.


## Release 0.1.1 — host security adaptation

Requires the forthcoming MC 0.9.10 host. Verified direct browser downloads replace blocked Worker asset redirects; reject traversal and invalid repository paths. Native in-app verification is pending.

## Release 0.1.2 — complete catalog package

Bundle source-owned catalog description, changelog and original PNG icon; declare the packaged README. Existing verified browser download behavior is unchanged. Optional screenshots are omitted until captured in the actual app.

Validate and package with the Plugin Author kit using `--official-release` and `-OfficialRelease`. Output: `github-releases-0.1.2-store.mcx`. Submit this single archive; no separate image or metadata upload is needed.
