# Shared Plugin Conventions

## Repository structure

- Put every plugin in `plugins/<plugin-id>/`.
- Keep the folder name, manifest `id`, scheme, and `.mcx` filename aligned.
- Keep distributable files at the plugin root: `plugin.json`, `index.js`, and `README.md`.
- Official store releases additionally require root `catalog.json` and fixed PNG media paths; follow [OFFICIAL_PLUGIN_PACKAGE.md](OFFICIAL_PLUGIN_PACKAGE.md). Developers submit just the generated `.mcx`.
- Put specifications, tests, fixtures, and implementation notes under `dev/`; these are not packaged.
- Put knowledge shared by multiple plugins in this `docs/` folder.

## Runtime baseline

- Author filesystem plugins as self-contained worker scripts.
- Prefer read-only behavior and the minimum required permissions.
- Return complete canonical scheme paths from every filesystem method.
- Treat remote failures as explicit errors; an empty list means an existing empty directory.
- Keep remote-list caches bounded and short-lived.
- Never keep binary downloads in long-lived caches.

## Tooling baseline

Use the current Max Commander Plugin Author developer kit supplied by MC. Ordinary local plugins retain legacy compatibility; these official store releases explicitly target MC `0.9.10`, which is not yet a shipped/native-tested certification.

Validate and package with the scripts shipped by that skill. Generated packages belong under `plugins/packed/`.

