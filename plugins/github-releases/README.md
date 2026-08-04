# GitHub Releases

Browse public GitHub releases and their downloadable assets as a read-only Max Commander filesystem.

The filesystem root contains the configured repositories. Each repository contains paginated releases; every release contains generated `RELEASE_NOTES.md` content and its published assets.

## Setup

1. Install `github-releases.mcx` and enable the plugin.
2. Open the plugin settings.
3. Enter public repositories as comma-separated `owner/repository` values.
4. Browse `github-releases://`.

The default repository is `sterling-max/max-commander`.

## Settings

- **Public repositories:** comma-separated `owner/repository` values.
- **Releases per page:** GitHub releases requested per page, constrained to 1-100.
- **Maximum in-memory asset size:** rejects larger assets before Max Commander attempts to keep them in worker memory; default 25 MiB.
- **API cache duration:** bounded release metadata cache, constrained to 30-120 seconds.

## Permissions

- `filesystem.read`: exposes releases, release notes, and assets through a virtual filesystem.
- `network.http`: calls the public GitHub REST API and downloads selected public release assets. Browser-worker CORS rules still apply.

The plugin does not request write, shell, clipboard, or secure-vault permissions. It does not authenticate to GitHub.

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
plugins/packed/github-releases.mcx
```

## Compatibility

- Authored with Max Commander Plugin Author skill `1.1.0`.
- Targets the Max Commander `0.9.1` plugin contract.
- Static validation and isolated provider tests are included; an in-app smoke test is still required in the target Max Commander build.

## Known limitations

- Public repositories only; private repositories and authenticated rate limits are deferred to v2.
- GitHub's anonymous API rate limit applies.
- Draft releases are not available anonymously.
- Assets larger than the configured in-memory limit cannot be read or copied through this plugin.
- Release source archives are not exposed in v1.
- Remote asset downloads depend on GitHub's redirect chain satisfying WebView2 worker CORS rules.
- No host streaming, background progress, retry queue, or resumable download support.

