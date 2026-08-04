# Max Commander Plugins

This repository contains the version-controlled source for independently installable Max Commander plugins.

## Layout

```text
docs/                    Shared architecture and product notes
plugins/<plugin-id>/     One source folder per plugin
plugins/packed/          Generated `.mcx` packages (ignored)
```

Each plugin owns its manifest, runtime, README, and development specification. Shared knowledge that applies across plugins belongs in `docs/`.

See [Plugin Development Runbook](docs/PLUGIN_DEVELOPMENT_RUNBOOK.md) for the validate, package,
install, test, and release workflow. The Max Commander host repository's `plugins/` directory is
only an ignored local runtime installation directory.

## Plugins

- `github-releases`: browse public GitHub releases and assets as a read-only filesystem.
- `jellyfin`, `qbittorrent`, `steam-library`, `vault`, and `yts`: product integrations.
- `sample-fs` and `sample-tool`: contract examples and test fixtures.
